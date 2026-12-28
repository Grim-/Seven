import { CellRect } from '../CellRect.js';
import { seedOf } from '../Rng.js';
import { createMap, fieldFromBinary } from '../MapValue.js';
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

/** A shape `{ id, tags, bounds, center }` around cells (offsets row by row over a map `width` wide). */
function shapeAround(id, cells, width) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const i of cells) {
    const x = i % width;
    const y = (i - x) / width;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  const bounds = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  return { id, tags: [], bounds, center: { x: x0 + Math.floor(bounds.width / 2), y: y0 + Math.floor(bounds.height / 2) } };
}

/**
 * The corridors: the floor cells in no room, by piece (side by side), numbered by their first cell row by row.
 * Gives each cell's corridor number and the shapes.
 */
function corridorPieces(cells, width, height) {
  const number = new Map();
  const items = [];
  for (const start of [...cells].sort((a, b) => a - b)) {
    if (number.has(start)) continue;
    const n = items.length + 1;
    const piece = [start];
    number.set(start, n);
    for (let k = 0; k < piece.length; k++) {
      const i = piece[k];
      const x = i % width;
      const y = (i - x) / width;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]) {
        if (j < 0 || number.has(j) || !cells.has(j)) continue;
        number.set(j, n);
        piece.push(j);
      }
    }
    items.push(shapeAround(`corridor_${n}`, piece, width));
  }
  return { number, items };
}

const movedItem = (item, dx, dy) => ({ ...item, bounds: { ...item.bounds, x: item.bounds.x + dx, y: item.bounds.y + dy }, ...(item.center ? { center: { x: item.center.x + dx, y: item.center.y + dy } } : {}) });

/**
 * Plans a dungeon of a map `width` × `height`: its rooms, corridors and floor laid out once, holding only the floor
 * cells. Gives `over(area)`: the Map over an area (floor; rooms and corridors with every shape, moved with the area,
 * numbered over all of the map), drawn from the layout.
 */
export async function planDungeon({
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

  const floor = dungeon.gridManager.dungeonGrid.on;
  const rects = dungeon.rooms.map((room) => room.roomCellRect);
  const items = dungeon.rooms.map((room) => {
    const rect = room.roomCellRect;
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

  const inRoom = (i) => {
    const x = i % width;
    const y = (i - x) / width;
    return rects.some((rect) => rect.contains({ x, y }));
  };
  const corridors = corridorPieces(new Set([...floor].filter((i) => !inRoom(i))), width, height);

  return {
    over: (area) => {
      const { columns: w, rows: h } = area;
      const bin = new Uint8Array(w * h);
      const roomIndex = new Int32Array(w * h);
      const corridorIndex = new Int32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (area.row + y) * width + area.column + x;
          if (!floor.has(i)) continue;
          bin[y * w + x] = 1;
          corridorIndex[y * w + x] = corridors.number.get(i) ?? 0;
        }
      }
      rects.forEach((rect, index) => {
        for (let y = Math.max(area.row, rect.minY); y < Math.min(area.row + h, rect.minY + rect.height); y++) {
          for (let x = Math.max(area.column, rect.minX); x < Math.min(area.column + w, rect.minX + rect.width); x++) {
            const j = (y - area.row) * w + x - area.column;
            if (bin[j]) roomIndex[j] = index + 1;
          }
        }
      });
      const dx = -area.column;
      const dy = -area.row;
      return createMap({
        width: w,
        height: h,
        seed: numericSeed,
        channels: { floor: fieldFromBinary(bin) },
        primary: 'floor',
        collections: {
          rooms: { width: w, height: h, items: items.map((item) => movedItem(item, dx, dy)), index: roomIndex, links },
          corridors: { width: w, height: h, items: corridors.items.map((item) => movedItem(item, dx, dy)), index: corridorIndex },
        },
        primaryCollection: 'rooms',
        attachments: { origin: `dungeon:${kind}` },
      });
    },
  };
}
