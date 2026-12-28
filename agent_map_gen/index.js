import { seedOf } from './Rng.js';
import { CellRect } from './CellRect.js';
import { noiseAt } from './Noise.js';
import { ROOM_SHAPE_CLASSES } from './RoomShapes.js';
import { DEFAULT_ROOM_DEFS, DEFAULT_SHAPER_CONFIGS } from './defaults.js';
import { LandShaper } from './LandShaper.js';
import StampedLandShaper from './StampedLandShaper.js';
import ArchipelagoLandShaper from './ArchipelagoLandShaper.js';
import EnclosedLandShaper from './EnclosedLandShaper.js';
import VoidLandShaper from './VoidLandShaper.js';
import { BARRIER, LAND, VOID } from './LandShape.js';
import { createMap, fieldFromBinary, isLandBand, setBands } from './MapValue.js';

import {
  describeAllDungeonKinds,
  describeDungeonKind,
  planDungeon,
  listDungeonKinds,
} from './dungeon/DungeonKinds.js';
import { Dungeon } from './dungeon/Dungeon.js';
import { DungeonGenerator } from './dungeon/DungeonGenerator.js';
import {
  BUILTIN_AUTOMATA,
  BUILTIN_CORRIDOR_STYLES,
  BUILTIN_DUNGEONS,
  BUILTIN_ROOM_TYPES,
  DungeonRegistry,
} from './dungeon/DungeonRegistry.js';

import { exportToTmj, exportToTmjString } from './exportToTmj.js';
import { DEFAULT_PALETTE, pickRoomAtCanvas, renderMapToCanvas } from './renderMapToCanvas.js';
import {
  AreaKind,
  PlaceKind,
  TransitionKind,
  SemanticMapGraph,
  discoverAnchors,
  dungeonAnchorsFrom,
  newOverworldTally,
  overworldAnchorsFrom,
  OVERWORLD_RING_REACH,
  tallyOverworld,
  toAgentMarkdown,
} from './SemanticAnchors.js';
import {
  WANG_DUNGEON_ROCK,
  WANG_OVERWORLD_WATER_GRASS,
  WANG_OVERWORLD_GRASS_DIRT,
  WANG_OVERWORLD_SAND_WATER,
  WANG_TERRAIN_COLORS,
  DEFAULT_OVERWORLD_TERRAIN_MAPPING,
  DEFAULT_DUNGEON_TERRAIN_MAPPING,
  hasWangPairing,
  resolveDungeonTiles,
  resolveOverworldTiles,
  resolveMaterialTiles,
  TILE_READ_REACH,
  parseWangTileset,
} from './WangResolver.js';

export const SHAPER_KINDS = {
  stamped: StampedLandShaper,
  archipelago: ArchipelagoLandShaper,
  enclosed: EnclosedLandShaper,
  void: VoidLandShaper,
};

export function listShaperKinds() {
  return Object.entries(SHAPER_KINDS).map(([id, ShaperClass]) => ({
    id,
    label: ShaperClass.LABEL,
    description: ShaperClass.DESCRIPTION,
    fields: ShaperClass.FIELDS,
    defaultConfig: { ...(DEFAULT_SHAPER_CONFIGS[id] ?? {}) },
  }));
}

export function describeShaperKind(id) {
  const ShaperClass = SHAPER_KINDS[id];
  if (!ShaperClass) return `Unknown shaper kind: "${id}". Available: ${Object.keys(SHAPER_KINDS).join(', ')}`;
  return ShaperClass.describe();
}

export function describeAllShaperKinds() {
  const parts = [
    '# Map Generator Shaper Kinds',
    'These procedural land shapers define the gross physical terrain and landmass shape of a map.',
    ''
  ];
  for (const id of Object.keys(SHAPER_KINDS)) {
    parts.push(describeShaperKind(id));
    parts.push('');
  }
  return parts.join('\n');
}

/**
 * Plans the land of a map `width` × `height` with a shaper, a chunk at a time over `grid` (a `ChunkGrid`). Gives
 * `over(area)`: the Map over an area (land, its coast bands and classes), drawn from what was planned.
 */
export async function planMap({
  shaper = 'stamped',
  seed = 12345,
  width = 96,
  height = 96,
  config = {},
  context = {},
  grid,
  loading = null,
} = {}) {
  const ShaperClass = SHAPER_KINDS[shaper];
  if (!ShaperClass) {
    throw new Error(`agent_map_gen: unknown shaper "${shaper}". Available: ${Object.keys(SHAPER_KINDS).join(', ')}`);
  }

  const numericSeed = typeof seed === 'number' ? (seed >>> 0) : seedOf(seed);
  const planned = await new ShaperClass(config, null, context).plan(width, height, numericSeed, grid, loading);
  return {
    over: (area) => {
      const bands = planned.over(area);
      const land = new Float32Array(bands.length);
      for (let i = 0; i < bands.length; i++) land[i] = isLandBand(bands[i]) ? 1 : 0;
      // Land only: height, rivers and climate are their own steps (graph nodes), never baked into a shaper.
      const map = createMap({
        width: area.columns,
        height: area.rows,
        seed: numericSeed,
        channels: { land },
        primary: 'land',
        attachments: { origin: `overworld:${shaper}` },
      });
      return setBands(map, bands);
    },
  };
}

/**
 * Generates a single procedural terrain stamp mask (`Uint8Array` of `width * height`, 1 = painted, 0 = empty)
 * reusing `agent_map_gen`'s `ROOM_SHAPE_CLASSES` and multi-octave coast noise so authors can place
 * singular procedural islands, clearings, keeps, or ponds directly onto any map.
 */
export function generateTerrainStamp({
  shape = 'blob',
  width = 24,
  height = 24,
  seed = 12345,
  roughness = 0.25,
  scale = 0.14,
} = {}) {
  const w = Math.max(3, Math.min(128, Math.round(width)));
  const h = Math.max(3, Math.min(128, Math.round(height)));
  const numericSeed = typeof seed === 'number' ? (seed >>> 0) : seedOf(seed);
  const ShapeClass = ROOM_SHAPE_CLASSES[shape] || ROOM_SHAPE_CLASSES.blob;
  const def = DEFAULT_ROOM_DEFS[shape] ?? {};
  const instance = new ShapeClass(def);
  const pad = roughness > 0 ? 2 : 0;
  const innerW = Math.max(3, w - pad * 2);
  const innerH = Math.max(3, h - pad * 2);
  const bounds = new CellRect(pad, pad, innerW, innerH);

  const mask = new Uint8Array(w * h);
  for (const cell of instance.generateRoomCells({ seed: numericSeed }, bounds, def.layoutsizemultiplier ?? 1)) {
    if (cell.x >= 0 && cell.y >= 0 && cell.x < w && cell.y < h) {
      mask[cell.y * w + cell.x] = 1;
    }
  }

  // Optional organic noise roughening along the perimeter of the stamp
  if (roughness > 0) {
    const src = new Uint8Array(mask);
    const reach = Math.max(1, Math.min(4, Math.round(Math.min(w, h) * 0.12)));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const own = src[idx];
        let nearEdge = false;
        for (let dy = -reach; dy <= reach && !nearEdge; dy++) {
          for (let dx = -reach; dx <= reach && !nearEdge; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            const nb = nx >= 0 && ny >= 0 && nx < w && ny < h ? src[ny * w + nx] : 0;
            if (nb !== own) nearEdge = true;
          }
        }
        if (!nearEdge) continue;
        const n = noiseAt(numericSeed + 9173, x, y, scale);
        if (own === 1 && n < roughness * 0.85) mask[idx] = 0;
        else if (own === 0 && n > 1 - roughness * 0.75) mask[idx] = 1;
      }
    }
  }

  return createMap({
    width: w,
    height: h,
    seed: numericSeed,
    channels: { mask: fieldFromBinary(mask) },
    primary: 'mask',
    attachments: { origin: `stamp:${shape}` },
  });
}

export * from './MapValue.js';
export * from './Climate.js';
export * from './Carve.js';
export * from './Pieces.js';
export * from './Area.js';
export { randomFloat } from './Rng.js';

export {
  LandShaper,
  StampedLandShaper,
  ArchipelagoLandShaper,
  EnclosedLandShaper,
  VoidLandShaper,
  LAND,
  VOID,
  BARRIER,
  planDungeon,
  listDungeonKinds,
  describeDungeonKind,
  describeAllDungeonKinds,
  Dungeon,
  DungeonGenerator,
  DungeonRegistry,
  BUILTIN_DUNGEONS,
  BUILTIN_CORRIDOR_STYLES,
  BUILTIN_AUTOMATA,
  BUILTIN_ROOM_TYPES,
  exportToTmj,
  exportToTmjString,
  renderMapToCanvas,
  pickRoomAtCanvas,
  DEFAULT_PALETTE,
  AreaKind,
  PlaceKind,
  TransitionKind,
  SemanticMapGraph,
  discoverAnchors,
  dungeonAnchorsFrom,
  newOverworldTally,
  overworldAnchorsFrom,
  OVERWORLD_RING_REACH,
  tallyOverworld,
  toAgentMarkdown,
  WANG_DUNGEON_ROCK,
  WANG_OVERWORLD_WATER_GRASS,
  WANG_OVERWORLD_GRASS_DIRT,
  WANG_OVERWORLD_SAND_WATER,
  WANG_TERRAIN_COLORS,
  DEFAULT_OVERWORLD_TERRAIN_MAPPING,
  DEFAULT_DUNGEON_TERRAIN_MAPPING,
  hasWangPairing,
  resolveDungeonTiles,
  resolveOverworldTiles,
  resolveMaterialTiles,
  TILE_READ_REACH,
  parseWangTileset,
};
