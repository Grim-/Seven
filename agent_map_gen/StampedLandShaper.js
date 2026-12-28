import { LandShaper } from './LandShaper.js';
import { octavesNoise } from './Noise.js';
import { AROUND, LAND, MAX_EDGE_RINGS, landMassPlan } from './LandShape.js';
import { CellRect } from './CellRect.js';
import { randomChance, randomFloat, randomRange, randomWeighted } from './Rng.js';
import { ROOM_SHAPE_CLASSES } from './RoomShapes.js';
import { DEFAULT_ROOM_DEFS, DEFAULT_SHAPER_CONFIGS } from './defaults.js';

const PURPOSE = 'land-stamp';
const SHAPE_SEED_STEP = 7919;
const MIN_ASPECT = 0.6;
const MAX_ASPECT = 1.4;
const ISLAND_SEED_STEP = 104729;
/** How far the coast wanders off the shapes as laid out, in tiles of the layout, when they are drawn bigger. */
const COAST_WANDER = 5;
const COAST_WANDER_SCALE = 0.12;
const COAST_SEED = 6271;

/**
 * Land only: shapes stamped and blended into one landmass. Coast roughening, height, rivers and climate
 * are their own nodes (Coast & Edge Pass, Distance / Elevation, Carve Path, Climate), wired after it.
 */
export default class StampedLandShaper extends LandShaper {
  static KIND = 'stamped';
  static LABEL = 'Stamped Continental Landmass';
  static DESCRIPTION = 'Constructs an organic, contiguous continent or island by stamping and blending procedural geometric and noise-deformed shapes.';

  static FIELDS = [
    ...LandShaper.FIELDS.filter((field) => field.id !== 'threshold' && field.id !== 'scale'),
    { id: 'mincount', group: 'Shape', common: true, label: 'Min shapes', step: 1, min: 1, max: 200, description: 'Fewest shapes laid down to build the land.' },
    { id: 'maxcount', group: 'Shape', common: true, label: 'Max shapes', step: 1, min: 1, max: 200, description: 'Most shapes laid down to build the land.' },
    { id: 'minsize', group: 'Shape', common: true, label: 'Min shape size', step: 1, min: 3, max: 256, description: 'Smallest shape, in tiles across on a map 128 across (as tiles with Fit to map off).' },
    { id: 'maxsize', group: 'Shape', common: true, label: 'Max shape size', step: 1, min: 3, max: 256, description: 'Largest shape, in tiles across on a map 128 across (as tiles with Fit to map off).' },
    { id: 'layouts', group: 'Shape', label: 'Shape mix', kind: 'weights', max: 10, items: Object.entries(DEFAULT_ROOM_DEFS).map(([id, def]) => ({ id, label: def.label ?? id })), description: 'How often each shape is picked when laying down the land.' },
    { id: 'offset', group: 'Shape', label: 'Offset', step: 0.05, min: 0, max: 1, description: 'Furthest the first shape can land from the middle of the map, as a share of half its size.' },
    { id: 'carvechance', group: 'Shape', common: true, label: 'Carve chance', step: 0.05, min: 0, max: 1, description: 'Chance each shape after the first cuts barrier out of the land instead of adding land, making bays and inlets.' },
    { id: 'edgemargin', group: 'Coast', label: 'Edge margin', step: 1, min: 1, max: 48, description: 'Cells at the map edge that are always barrier.' },
    { id: 'rings', group: 'Coast', common: true, label: 'Edge rings', step: 1, min: 0, max: MAX_EDGE_RINGS, description: 'Rings between the barrier and the land.' },
  ];

  constructor(cfg = {}, reg = null, context = {}) {
    const merged = { ...DEFAULT_SHAPER_CONFIGS.stamped, ...cfg };
    super(merged, reg, context);
  }

  inEdge(x, y, width, height) {
    const margin = this.edgeOf(width, height, this.cfg.edgemargin ?? 6);
    return x < margin || y < margin || x >= width - margin || y >= height - margin;
  }

  /** The stamped shapes: the land cells they leave (1 for land, row by row over the layout), before tidying. */
  async gather(map) {
    const { width, height } = (this.laid = this.design(map.width, map.height));
    this.land = new Uint8Array(width * height);
    this.stampIsland(this.land, width, height, map.seed, new CellRect(0, 0, width, height), 0, 1);
  }

  /** The map cell's place in the layout. */
  laidAt(x, y) {
    const { width, height, across } = this.laid;
    return {
      x: Math.max(0, Math.min(width - 1, Math.floor((x + 0.5) / across))),
      y: Math.max(0, Math.min(height - 1, Math.floor((y + 0.5) / across))),
    };
  }

  /** Whether a map cell is land: the layout's land there, its edges smoothed and its coast roughened when it is drawn bigger. */
  landAt(seed, x, y) {
    const { width, height, across } = this.laid;
    if (across === 1) return this.land[y * width + x] === 1;
    if (across < 1) {
      const at = this.laidAt(x, y);
      return this.land[at.y * width + at.x] === 1;
    }
    const wander = COAST_WANDER * Math.min(1, across - 1);
    const px = (x + 0.5) / across;
    const py = (y + 0.5) / across;
    const octaves = 2 + Math.ceil(Math.log2(across));
    const u = px - 0.5 + (octavesNoise(seed + COAST_SEED, px, py, octaves, COAST_WANDER_SCALE) - 0.5) * wander;
    const v = py - 0.5 + (octavesNoise(seed + COAST_SEED * 2, px, py, octaves, COAST_WANDER_SCALE) - 0.5) * wander;
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const tx = u - x0;
    const ty = v - y0;
    const at = (cx, cy) => (cx < 0 || cy < 0 || cx >= width || cy >= height ? 0 : this.land[cy * width + cx]);
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty >= 0.5;
  }

  seededOver(map, area) {
    const mask = new Uint8Array(area.columns * area.rows);
    for (let y = 0; y < area.rows; y++) {
      for (let x = 0; x < area.columns; x++) if (this.landAt(map.seed, area.column + x, area.row + y)) mask[y * area.columns + x] = LAND;
    }
    return mask;
  }

  layouts() {
    const custom = this.cfg.layouts ?? { blob: 6, circular: 3, cross: 1, rectangle: 0 };
    return Object.entries(custom)
      .filter(([id, weight]) => weight > 0 && ROOM_SHAPE_CLASSES[id])
      .map(([id, weight]) => ({ value: id, weight }));
  }

  /** Whether an island given `area` may reach `cell`. */
  reaches(area, seed, cell) {
    return area.contains(cell);
  }

  /** Stamps one island's shapes into `land` (1 for land, row by row over a grid `width` × `height`) inside `area`. */
  stampIsland(land, width, height, mapSeed, area, island, scale) {
    const cfg = this.cfg;
    const layouts = this.layouts();
    if (!layouts.length) return;

    const seed = mapSeed + island * ISLAND_SEED_STEP;
    const rolled = Math.round(randomRange(seed, PURPOSE, cfg.mincount, Math.max(cfg.mincount, cfg.maxcount), 0, 0));
    const count = Math.max(1, Math.round(rolled * scale * scale));
    const centre = {
      x: Math.floor(area.minX + area.width / 2 + randomRange(seed, PURPOSE, -cfg.offset, cfg.offset, 0, 1) * area.width / 2),
      y: Math.floor(area.minY + area.height / 2 + randomRange(seed, PURPOSE, -cfg.offset, cfg.offset, 0, 2) * area.height / 2),
    };

    for (let i = 0; i < count; i++) {
      const at = i === 0 ? centre : this.coastCell(land, width, height, seed, i, area) ?? centre;
      const carve = i > 0 && randomChance(seed, PURPOSE, cfg.carvechance, 1, i);
      const size = randomRange(seed, PURPOSE, cfg.minsize, Math.max(cfg.minsize, cfg.maxsize), 2, i) * scale;
      const aspect = randomRange(seed, PURPOSE, MIN_ASPECT, MAX_ASPECT, 3, i);
      const shapeWidth = Math.max(3, Math.round(size * aspect));
      const shapeHeight = Math.max(3, Math.round(size / aspect));

      const shapeId = randomWeighted(seed, PURPOSE, layouts, 4, i);
      const ShapeClass = ROOM_SHAPE_CLASSES[shapeId];
      const def = this.context.roomDefs?.[shapeId] ?? DEFAULT_ROOM_DEFS[shapeId] ?? {};
      const shape = new ShapeClass(def);
      const bounds = new CellRect(at.x - Math.floor(shapeWidth / 2), at.y - Math.floor(shapeHeight / 2), shapeWidth, shapeHeight);

      for (const cell of shape.generateRoomCells({ seed: seed + i * SHAPE_SEED_STEP }, bounds, def.layoutsizemultiplier ?? 1)) {
        if (!this.reaches(area, seed, cell)) continue;
        if (cell.x < 0 || cell.y < 0 || cell.x >= width || cell.y >= height) continue;
        if (this.inEdge(cell.x, cell.y, width, height)) continue;
        land[cell.y * width + cell.x] = carve ? 0 : 1;
      }
    }
  }

  /** A land cell of `area` on the coast (beside sea or the map's edge), picked by the seed from those row by row. */
  coastCell(land, width, height, seed, i, area) {
    const coast = [];
    for (let y = Math.max(0, area.minY); y < Math.min(height, area.minY + area.height); y++) {
      for (let x = Math.max(0, area.minX); x < Math.min(width, area.minX + area.width); x++) {
        if (land[y * width + x] && area.contains({ x, y }) && this.touchesVoid(land, width, height, x, y)) coast.push(y * width + x);
      }
    }

    if (!coast.length) return null;
    const key = coast[Math.min(coast.length - 1, Math.floor(randomFloat(seed, PURPOSE, 5, i) * coast.length))];
    return { x: key % width, y: Math.floor(key / width) };
  }

  touchesVoid(land, width, height, x, y) {
    for (const [dx, dy] of AROUND) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) return true;
      if (!land[ny * width + nx]) return true;
    }
    return false;
  }

  /** Which land pieces are kept: the largest. */
  keepLand(pieces) {
    const largest = pieces.largest();
    return (piece) => piece === largest;
  }

  /** The land mass: its edge cleared, the pieces `keepLand` keeps, the seas they enclose filled in. */
  async planned(map, loading = null) {
    loading?.progress?.('Land mass');
    return landMassPlan(this, map, {
      inEdge: (x, y) => this.inEdge(x, y, map.width, map.height),
      keep: (pieces) => this.keepLand(pieces, map),
      rings: this.cfg.rings ?? 2,
    });
  }
}
