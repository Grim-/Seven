import { LandShaper } from './LandShaper.js';
import { AROUND, LAND, MAX_EDGE_RINGS, VOID, clearEdge, edgeRings, fillEnclosed, keepLargest } from './LandShape.js';
import { CellRect } from './CellRect.js';
import { randomChance, randomFloat, randomRange, randomWeighted } from './Rng.js';
import { ROOM_SHAPE_CLASSES } from './RoomShapes.js';
import { DEFAULT_ROOM_DEFS, DEFAULT_SHAPER_CONFIGS } from './defaults.js';

const PURPOSE = 'land-stamp';
const SHAPE_SEED_STEP = 7919;
const MIN_ASPECT = 0.6;
const MAX_ASPECT = 1.4;
const ISLAND_SEED_STEP = 104729;

/**
 * Land only: shapes stamped and blended into one landmass. Coast roughening, height, rivers and climate
 * are their own nodes (Coast & Edge Pass, Distance / Elevation, Carve Path, Climate), wired after it.
 */
export default class StampedLandShaper extends LandShaper {
  static KIND = 'stamped';
  static LABEL = 'Stamped Continental Landmass';
  static DESCRIPTION = 'Constructs an organic, contiguous continent or island by stamping and blending procedural geometric and noise-deformed shapes.';

  static FIELDS = [
    ...LandShaper.FIELDS.filter((field) => field.id !== 'threshold'),
    { id: 'mincount', group: 'Shape', label: 'Min shapes', step: 1, min: 1, max: 200, description: 'Fewest shapes laid down to build the land.' },
    { id: 'maxcount', group: 'Shape', label: 'Max shapes', step: 1, min: 1, max: 200, description: 'Most shapes laid down to build the land.' },
    { id: 'minsize', group: 'Shape', label: 'Min size', step: 1, min: 3, max: 256, description: 'Smallest shape, in tiles across.' },
    { id: 'maxsize', group: 'Shape', label: 'Max size', step: 1, min: 3, max: 256, description: 'Largest shape, in tiles across.' },
    { id: 'layouts', group: 'Shape', label: 'Shape mix', kind: 'weights', max: 10, items: Object.entries(DEFAULT_ROOM_DEFS).map(([id, def]) => ({ id, label: def.label ?? id })), description: 'How often each shape is picked when laying down the land.' },
    { id: 'offset', group: 'Shape', label: 'Offset', step: 0.05, min: 0, max: 1, description: 'Furthest the first shape can land from the middle of the map, as a share of half its size.' },
    { id: 'carvechance', group: 'Shape', label: 'Carve chance', step: 0.05, min: 0, max: 1, description: 'Chance each shape after the first cuts barrier out of the land instead of adding land, making bays and inlets.' },
    { id: 'edgemargin', group: 'Edge', label: 'Edge margin', step: 1, min: 1, max: 48, description: 'Cells at the map edge that are always barrier.' },
    { id: 'rings', group: 'Edge', label: 'Edge rings', step: 1, min: 0, max: MAX_EDGE_RINGS, description: 'Rings between the barrier and the land.' },
  ];

  constructor(cfg = {}, reg = null, context = {}) {
    const merged = { ...DEFAULT_SHAPER_CONFIGS.stamped, ...cfg };
    super(merged, reg, context);
  }

  inEdge(x, y, width, height) {
    const margin = this.cfg.edgemargin ?? 6;
    return x < margin || y < margin || x >= width - margin || y >= height - margin;
  }

  seeded(width, height, seed) {
    const mask = new Uint8Array(width * height);
    this.stampIsland(mask, width, height, seed, new CellRect(0, 0, width, height), 0, 1);
    return mask;
  }

  layouts() {
    const custom = this.cfg.layouts ?? { blob: 6, circular: 3, cross: 1, rectangle: 0 };
    return Object.entries(custom)
      .filter(([id, weight]) => weight > 0 && ROOM_SHAPE_CLASSES[id])
      .map(([id, weight]) => ({ value: id, weight }));
  }

  stampIsland(mask, width, height, mapSeed, area, island, scale) {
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
      const at = i === 0 ? centre : this.coastCell(mask, width, height, seed, i, area) ?? centre;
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
        if (!area.contains(cell)) continue;
        if (cell.x < 0 || cell.y < 0 || cell.x >= width || cell.y >= height) continue;
        if (this.inEdge(cell.x, cell.y, width, height)) continue;
        mask[cell.y * width + cell.x] = carve ? VOID : LAND;
      }
    }
  }

  coastCell(mask, width, height, seed, i, area) {
    const coast = [];

    for (let y = area.minY; y <= area.maxY; y++) {
      for (let x = area.minX; x <= area.maxX; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        if (mask[y * width + x] !== LAND) continue;
        if (this.touchesVoid(mask, width, height, x, y)) coast.push({ x, y });
      }
    }

    if (!coast.length) return null;
    return coast[Math.min(coast.length - 1, Math.floor(randomFloat(seed, PURPOSE, 5, i) * coast.length))];
  }

  touchesVoid(mask, width, height, x, y) {
    for (const [dx, dy] of AROUND) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) return true;
      if (mask[ny * width + nx] === VOID) return true;
    }
    return false;
  }

  keepLand(grid) {
    keepLargest(grid);
  }

  async finish(grid, loading = null) {
    loading?.progress?.('Land mass');
    clearEdge(grid, (x, y) => this.inEdge(x, y, grid.width, grid.height));
    this.keepLand(grid);
    fillEnclosed(grid);

    loading?.progress?.('Land edge rings');
    return edgeRings(grid, this.cfg.rings ?? 2, this.interior);
  }
}
