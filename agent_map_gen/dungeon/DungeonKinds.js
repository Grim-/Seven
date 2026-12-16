import { CellRect } from '../CellRect.js';
import { seedOf } from '../Rng.js';
import { createMap, fieldFromBinary, shapesOfMask } from '../MapValue.js';
import { BUILTIN_DUNGEONS, DungeonRegistry } from './DungeonRegistry.js';
import { DungeonGenerator } from './DungeonGenerator.js';

export function listDungeonKinds() {
  return Object.values(BUILTIN_DUNGEONS).map((def) => ({
    id: def.id,
    label: def.label,
    description: def.description,
    roomAmount: def.roomamount,
    sideRoomCount: def.sideroomcount,
    corridorWidth: def.corridoorwidth,
    corridorStyles: def.corridorstyles.map((s) => s.style),
  }));
}

export function describeDungeonKind(id) {
  const def = BUILTIN_DUNGEONS[id];
  if (!def) return `Unknown dungeon kind: "${id}". Available: ${Object.keys(BUILTIN_DUNGEONS).join(', ')}`;

  const styles = def.corridorstyles.map((s) => s.style).join(', ');
  const lines = [
    `### Dungeon Kind: ${def.label} (\`${def.id}\`)`,
    def.description,
    '',
    `- **Room Count:** ${def.roomamount[0]} to ${def.roomamount[1]} rooms`,
    `- **Side Rooms:** ${def.sideroomcount[0]} to ${def.sideroomcount[1]} branches`,
    `- **Corridor Width:** ${def.corridoorwidth} tiles`,
    `- **Corridor Styles:** ${styles}`,
    `- **Allows Hidden Rooms:** ${def.allowhiddensidepaths ? 'Yes' : 'No'}`,
  ];
  return lines.join('\n');
}

export function describeAllDungeonKinds() {
  const parts = [
    '# Dungeon Generator Kinds',
    'These procedural generators create underground spaces with rooms, corridors, and branching structures.',
    ''
  ];
  for (const id of Object.keys(BUILTIN_DUNGEONS)) {
    parts.push(describeDungeonKind(id));
    parts.push('');
  }
  return parts.join('\n');
}

export async function generateDungeon({
  kind = 'standard',
  seed = 12345,
  width = 64,
  height = 64,
  config = {},
  customDefs = {},
  loading = null,
} = {}) {
  const reg = new DungeonRegistry(customDefs);
  if (!reg.has('dungeons', kind)) {
    throw new Error(`agent_map_gen: unknown dungeon kind "${kind}". Available: ${reg.ids('dungeons').join(', ')}`);
  }

  if (Object.keys(config).length) {
    const baseDef = reg.def('dungeons', kind);
    reg.dungeons[kind] = { ...baseDef, ...config };
  }

  const numericSeed = typeof seed === 'number' ? (seed >>> 0) : seedOf(seed);
  const bounds = new CellRect(0, 0, width, height);
  const generator = new DungeonGenerator(reg, kind, bounds, numericSeed);
  const dungeon = await generator.generate(loading);

  const floorMask = dungeon.floorMask();
  const floor = fieldFromBinary(floorMask);
  const roomIndex = new Int32Array(width * height);

  const items = dungeon.rooms.map((room, index) => {
    const rect = room.roomCellRect;
    for (let y = Math.max(0, rect.minY); y < Math.min(height, rect.minY + rect.height); y++) {
      for (let x = Math.max(0, rect.minX); x < Math.min(width, rect.minX + rect.width); x++) {
        const i = y * width + x;
        if (floorMask[i]) roomIndex[i] = index + 1;
      }
    }
    const type = room.roomType ?? 'normal';
    return {
      id: String(room.id),
      label: type === 'start' ? 'Start' : type === 'end' ? 'End' : `Room ${room.id}`,
      tags: [...room.tags],
      bounds: { x: rect.minX, y: rect.minY, width: rect.width, height: rect.height },
      center: { x: room.center.x, y: room.center.y },
      data: {
        type,
        isOnCriticalPath: room.isOnCriticalPath,
        criticalPathIndex: room.criticalPathIndex,
        hidden: dungeon.hiddenRooms.has(room),
      },
    };
  });

  const links = dungeon.connectionManager.allConnections.map((c) => ({
    a: String(c.roomA.id),
    b: String(c.roomB.id),
    length: c.corridoor?.path.length ?? 0,
  }));

  const corridorCells = new Uint8Array(width * height);
  for (let i = 0; i < corridorCells.length; i++) corridorCells[i] = floorMask[i] && !roomIndex[i] ? 1 : 0;

  return createMap({
    width,
    height,
    seed: numericSeed,
    channels: { floor },
    primary: 'floor',
    collections: {
      rooms: { width, height, items, index: roomIndex, links },
      corridors: shapesOfMask(corridorCells, width, height, 'corridor'),
    },
    primaryCollection: 'rooms',
    attachments: { origin: `dungeon:${kind}` },
  });
}
