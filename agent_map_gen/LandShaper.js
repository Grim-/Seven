import { noiseAt, octavesNoise } from './Noise.js';
import { randomChance } from './Rng.js';
import { AROUND, CARDINALS, DIAGONALS, LAND, VOID, interiorLand } from './LandShape.js';
import { cutField, grownArea } from './Area.js';

/** The shorter side, in tiles, of the map a shaper's sizes are set for: with Fit To Map, land is laid out at this size and drawn over a map of any size. */
export const DESIGN_SIDE = 128;
const DETAIL_ROUGHNESS = 0.35;
const MAX_DETAIL_OCTAVES = 5;
const NOISE_OFFSET = 7717;
const GAP_VOID_NEIGHBOURS = 5;
const PATH_LAND_NEIGHBOURS = 2;
const CORNER_VOID_CARDINALS = 2;
const CORNER_LAND_DIAGONALS = 2;
const SPECK_VOID_CARDINALS = 2;

export class LandShaper {
  static KIND = 'base';
  static LABEL = 'Base Land Shaper';
  static DESCRIPTION = 'Base procedural land generator using thresholded noise and cellular smoothing passes.';

  static FIELDS = [
    { id: 'enabled', group: 'Shape', label: 'Enabled', kind: 'toggle', description: 'Off gives solid land with nothing shaped at all.' },
    { id: 'fit', group: 'Shape', label: 'Fit to map', kind: 'toggle', description: 'The land fills a map of any size the same way: sizes are set for a map 128 tiles across and grow or shrink with it. Off, sizes are plain tiles.' },
    { id: 'threshold', group: 'Shape', common: true, label: 'Threshold', step: 0.01, min: 0, max: 1, description: 'Shape values below this are not land. Higher means less land.' },
    { id: 'scale', group: 'Shape', common: true, label: 'Scale', step: 0.005, min: 0.005, max: 0.5, description: 'Noise frequency. Lower makes bigger, broader shapes.' },
    { id: 'gaps', group: 'Coast', label: 'Gap passes', step: 1, min: 0, max: 10, description: 'Passes trimming land nubs that poke out, sparing narrow necks.' },
    { id: 'smooth', group: 'Coast', label: 'Smooth passes', step: 1, min: 0, max: 10, description: 'Passes filling corners to round off stair-steps.' },
    { id: 'cornerchance', group: 'Coast', label: 'Corner chance', step: 0.05, min: 0, max: 1, description: 'Chance a corner is filled on each smooth pass.' },
    { id: 'specks', group: 'Coast', label: 'Speck passes', step: 1, min: 0, max: 10, description: 'Passes filling single-cell pocks inside land.' },
    { id: 'margin', group: 'Coast', label: 'Margin', step: 1, min: 0, max: 24, description: 'Cells at the world edge the tidying passes leave alone.' },
    { id: 'rim', group: 'Coast', label: 'Rim rings', step: 1, min: 0, max: 2, description: 'Rings of rock then dirt between land and void.' },
  ];

  static describe() {
    const lines = [
      `### Shaper Kind: ${this.LABEL} (\`${this.KIND}\`)`,
      this.DESCRIPTION,
      '',
      '#### Configurable Properties:'
    ];
    for (const f of this.FIELDS) {
      lines.push(`- **${f.id}** (${f.group} / ${f.label}): ${f.description || ''}`);
    }
    return lines.join('\n');
  }

  constructor(cfg = {}, reg = null, context = {}) {
    this.cfg = cfg;
    this.reg = reg;
    this.context = context;
    this.interior = interiorLand(cfg);
  }

  /**
   * Plans the land of a map `width` × `height`: what it needs from all of the map is gathered a chunk at a time over
   * `grid` (a `ChunkGrid`). Gives `over(area)`: the land bands over an area of the map, reading only around it.
   */
  async plan(width, height, seed, grid, loading = null) {
    if (this.cfg.enabled === false) return { over: (area) => new Uint8Array(area.columns * area.rows).fill(this.interior) };
    loading?.progress?.('Land noise');
    this.across = this.design(width, height).across;
    this.prepare(width, height, seed);
    const map = { width, height, seed, grid };
    await this.gather(map, loading);
    return this.planned(map, loading);
  }

  prepare(width, height, seed) {
  }

  /** What the land needs from all of the map before any area of it is drawn (none, for noise alone). */
  async gather(map, loading = null) {
  }

  /** The land over an area, once gathered. */
  async planned(map, loading = null) {
    return { over: (area) => this.tidied(map, area) };
  }

  /** The size the land is laid out at, and how many map tiles one of its tiles covers: the map's own, unless it is fitted to it. */
  design(width, height) {
    if (this.cfg.fit !== true) return { width, height, across: 1 };
    const across = Math.min(width, height) / DESIGN_SIDE;
    return { width: Math.max(1, Math.round(width / across)), height: Math.max(1, Math.round(height / across)), across };
  }

  /** The sea kept at the map's edge, in map tiles: thinner on a map smaller than its sizes are set for. */
  edgeOf(width, height, margin) {
    return Math.max(1, Math.round(margin * Math.min(1, this.design(width, height).across)));
  }

  /** The shape noise at a map cell; drawn bigger than it was laid out, finer noise is added so its coast stays rough. */
  value(seed, x, y) {
    const across = this.across ?? 1;
    const scale = (this.cfg.scale ?? 0.08) / across;
    if (across <= 1) return noiseAt(seed + NOISE_OFFSET, x, y, scale);
    return octavesNoise(seed + NOISE_OFFSET, x, y, Math.min(MAX_DETAIL_OCTAVES, 1 + Math.ceil(Math.log2(across))), scale, DETAIL_ROUGHNESS);
  }

  /** The land seeded over an area, before tidying: LAND where the shape value reaches the threshold. */
  seededOver(map, area) {
    const mask = new Uint8Array(area.columns * area.rows);
    const threshold = this.cfg.threshold ?? 0.35;
    for (let y = 0; y < area.rows; y++) {
      for (let x = 0; x < area.columns; x++) {
        mask[y * area.columns + x] = this.value(map.seed, area.column + x, area.row + y) >= threshold ? LAND : VOID;
      }
    }
    return mask;
  }

  /** The tidying passes, in order. */
  passes() {
    const { cfg } = this;
    return [
      ...Array.from({ length: cfg.gaps ?? 1 }, (_, pass) => ({ worker: fillGaps, pass })),
      ...Array.from({ length: cfg.smooth ?? 2 }, (_, pass) => ({ worker: smoothCorners, pass })),
      ...Array.from({ length: cfg.specks ?? 1 }, (_, pass) => ({ worker: dissolveSpecks, pass })),
    ];
  }

  /** The land over an area after the tidying passes: each reads a cell past the last, so it reads that many past the area. */
  tidied(map, area) {
    const passes = this.passes();
    const over = grownArea(area, passes.length, map.width, map.height);
    const grid = { mask: this.seededOver(map, over), area: over, width: map.width, height: map.height, cfg: this.cfg, seed: map.seed };
    for (const { worker, pass } of passes) run(grid, worker, pass);
    return cutField(grid.mask, over, area);
  }
}

/** One tidying pass over the cells of `grid.area` off the map's margin; a cell outside the area reads as VOID, so the area is right a cell further in each pass. */
function run(grid, worker, pass) {
  const { mask, area, width, height, cfg } = grid;
  const next = mask.slice();
  const margin = cfg.margin ?? 1;
  for (let y = Math.max(margin, area.row); y < Math.min(height - margin, area.row + area.rows); y++) {
    for (let x = Math.max(margin, area.column); x < Math.min(width - margin, area.column + area.columns); x++) {
      worker(grid, next, x, y, pass);
    }
  }
  grid.mask = next;
}

const localOf = (grid, x, y) => (y - grid.area.row) * grid.area.columns + x - grid.area.column;

function at(grid, x, y) {
  const { area } = grid;
  if (x < area.column || y < area.row || x >= area.column + area.columns || y >= area.row + area.rows) return VOID;
  return grid.mask[localOf(grid, x, y)];
}

function around(grid, x, y, dirs, want) {
  let found = 0;
  for (const [dx, dy] of dirs) if (at(grid, x + dx, y + dy) === want) found++;
  return found;
}

function isTrail(grid, x, y) {
  return around(grid, x, y, CARDINALS, LAND) <= PATH_LAND_NEIGHBOURS;
}

function fillGaps(grid, next, x, y) {
  if (at(grid, x, y) !== LAND) return;
  if (around(grid, x, y, AROUND, VOID) < GAP_VOID_NEIGHBOURS) return;
  if (isTrail(grid, x, y)) return;

  next[localOf(grid, x, y)] = VOID;
}

function smoothCorners(grid, next, x, y, pass) {
  if (at(grid, x, y) !== VOID) return;
  if (around(grid, x, y, CARDINALS, VOID) < CORNER_VOID_CARDINALS) return;
  if (around(grid, x, y, DIAGONALS, LAND) < CORNER_LAND_DIAGONALS) return;
  if (!randomChance(grid.seed, 'land-corner', grid.cfg.cornerchance ?? 0.7, pass, y * grid.width + x)) return;

  next[localOf(grid, x, y)] = LAND;
}

function dissolveSpecks(grid, next, x, y) {
  if (at(grid, x, y) !== VOID) return;
  if (around(grid, x, y, CARDINALS, VOID) >= SPECK_VOID_CARDINALS) return;

  next[localOf(grid, x, y)] = LAND;
}
