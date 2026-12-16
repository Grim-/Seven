import { BARRIER, LAND, VOID, edgeRings } from './LandShape.js';

/**
 * The one map format agent_map_gen produces and consumes (Seven's graph Map, `src/shared/graphTypes/values.ts`):
 *
 * {
 *   width, height, seed,
 *   channels: { [name]: Float32Array },   // continuous per-cell values: land, height, water, floor, road, mask, …
 *   primary: string | null,               // the channel the map stands for as one Float (land, floor, mask)
 *   categories: { [name]: Int32Array },   // discrete per-cell classes: `bands` (raw coast rings), `coast` (COAST_CLASS)
 *   tiles: Int32Array,                    // Tile code per cell (0 = Empty), worked out from the cell's Biome
 *   biome: { id: Int32Array, main: Int32Array }, // Biome code per cell and its main Tile code
 *   collections: { [name]: { width, height, items, index, links? } }, // shapes; index = item place + 1, 0 = none
 *   primaryCollection: string | null,
 *   attachments: { origin?, edgeTile?, … } // things carried for consumers
 * }
 *
 * Items: { id, label?, tags, bounds: { x, y, width, height }, center?: { x, y }, biome?: { id, main }, data? }.
 * Conventions: no NaN in channels; `water` 0 = none … 100 = deep channel; `land` / `floor` / `mask` are 0..1.
 */

export const BAND_BEACH = 253;
export const BAND_SHALLOWS = 254;

/** Coast class codes kept in the `coast` category (0 = not classed). Biome rules match them by name. */
export const COAST_CLASS = { sea: 1, shallows: 2, beach: 3, land: 4 };

export function createMap({
  width,
  height,
  seed = 0,
  channels = {},
  primary = null,
  categories = {},
  collections = {},
  primaryCollection = null,
  attachments = {},
}) {
  const size = width * height;
  return {
    width,
    height,
    seed,
    channels,
    primary,
    categories,
    tiles: new Int32Array(size),
    biome: { id: new Int32Array(size), main: new Int32Array(size) },
    collections,
    primaryCollection,
    attachments,
  };
}

const cloneItem = (item) => ({
  ...item,
  tags: [...item.tags],
  bounds: { ...item.bounds },
  ...(item.center ? { center: { ...item.center } } : {}),
  ...(item.biome ? { biome: { ...item.biome } } : {}),
});

export function cloneMap(src) {
  const copyAll = (record) => Object.fromEntries(Object.entries(record).map(([k, v]) => [k, v.slice()]));
  return {
    ...src,
    channels: copyAll(src.channels),
    categories: copyAll(src.categories),
    tiles: src.tiles.slice(),
    biome: { id: src.biome.id.slice(), main: src.biome.main.slice() },
    collections: Object.fromEntries(
      Object.entries(src.collections).map(([k, c]) => [
        k,
        { ...c, items: c.items.map(cloneItem), index: c.index.slice(), ...(c.links ? { links: c.links.map((l) => ({ ...l })) } : {}) },
      ])
    ),
    attachments: { ...src.attachments },
  };
}

export function isLandBand(v) {
  return v >= LAND && v <= 3;
}

/** True for maps that describe a dungeon (floor channel, no land channel). */
export function isDungeonMap(map) {
  return Boolean(map.channels.floor) && !map.channels.land;
}

/** The channel a binary selection reads by default: the map's primary, else mask / land / floor, else the first. */
export function primaryMaskField(map) {
  if (map.primary && map.channels[map.primary]) return map.primary;
  for (const name of ['mask', 'land', 'floor']) if (map.channels[name]) return name;
  return Object.keys(map.channels)[0] ?? null;
}

export function binaryOf(values) {
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) out[i] = values[i] >= 0.5 ? 1 : 0;
  return out;
}

export function countOn(values) {
  let n = 0;
  for (let i = 0; i < values.length; i++) if (values[i] >= 0.5) n++;
  return n;
}

export function fieldFromBinary(bin) {
  const out = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin[i] ? 1 : 0;
  return out;
}

/** Box-blurs a field by `radius` tiles (separable, two passes). Returns `values` itself when radius ≤ 0. */
export function blurField(values, width, height, radius) {
  if (radius <= 0) return values;
  const tmp = new Float32Array(values.length);
  const out = new Float32Array(values.length);
  const r = Math.round(radius);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const sx = x + k;
        if (sx < 0 || sx >= width) continue;
        sum += values[y * width + sx];
        n++;
      }
      tmp[y * width + x] = sum / n;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const sy = y + k;
        if (sy < 0 || sy >= height) continue;
        sum += tmp[sy * width + x];
        n++;
      }
      out[y * width + x] = sum / n;
    }
  }
  return out;
}

/**
 * Grey-scale morphology: each cell becomes the max (grow) or min (shrink) of the cells within `radius`
 * (round footprint). Identical to binary dilate / erode on 0/1 masks; off-map counts as 0.
 */
export function morphField(values, width, height, radius, grow) {
  const out = new Float32Array(values.length);
  const r = Math.max(0, Math.round(radius));
  const r2 = r * r;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let v = grow ? 0 : 1;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const nx = x + dx;
          const ny = y + dy;
          const s = nx < 0 || ny < 0 || nx >= width || ny >= height ? 0 : values[ny * width + nx];
          v = grow ? Math.max(v, s) : Math.min(v, s);
        }
      }
      out[y * width + x] = v;
    }
  }
  return out;
}

/** Raw coast ring codes for a binary land grid: land, then `rings` rings of beach / shallows, then barrier. */
export function coastBands(binaryLand, width, height, rings = 2) {
  const raw = new Uint8Array(width * height);
  for (let i = 0; i < binaryLand.length; i++) raw[i] = binaryLand[i] ? LAND : VOID;
  if (rings <= 0) return raw;
  return edgeRings({ mask: raw, width, height }, Math.min(2, rings), LAND);
}

/** The coast class (COAST_CLASS) of a raw ring code. */
export function coastClassOf(v) {
  if (v === BARRIER || v === VOID) return COAST_CLASS.sea;
  if (v === BAND_SHALLOWS) return COAST_CLASS.shallows;
  if (v === BAND_BEACH) return COAST_CLASS.beach;
  return COAST_CLASS.land;
}

/** Stores raw coast rings in `bands` and their classes in `coast`, always together. */
export function setBands(map, raw) {
  map.categories.bands = Int32Array.from(raw);
  map.categories.coast = Int32Array.from(raw, coastClassOf);
  return map;
}

/** Writes a binary land grid into `land` and rebuilds the coast rings and classes to match. */
export function setLand(map, binaryLand, rings = 2) {
  map.channels.land = fieldFromBinary(binaryLand);
  return setBands(map, coastBands(binaryLand, map.width, map.height, rings));
}

/** Raw coast rings of a map: its own, else rebuilt from its primary mask channel. */
export function bandsOf(map) {
  if (map.categories.bands) return map.categories.bands;
  const name = map.channels.land ? 'land' : primaryMaskField(map);
  const bin = name ? binaryOf(map.channels[name]) : new Uint8Array(map.width * map.height);
  return coastBands(bin, map.width, map.height, 2);
}

export function landRatio(map) {
  const land = map.channels.land;
  if (!land) return 0;
  return Number((countOn(land) / Math.max(1, land.length)).toFixed(3));
}

/** The shapes of a map's primary collection (rooms, islands…), else none. */
export function primaryShapes(map) {
  return (map.primaryCollection && map.collections[map.primaryCollection]) || null;
}

/** A shape of the map's primary collection by id. */
export function shapeById(map, id) {
  return primaryShapes(map)?.items.find((r) => r.id === id) ?? null;
}

/**
 * One shape per separate 4-connected area of `on` (a Uint8Array), as a collection:
 * `index` holds item place + 1 per cell (0 = none).
 */
export function shapesOfMask(on, width, height, idPrefix = 'area') {
  const index = new Int32Array(width * height);
  const items = [];
  const stack = [];
  for (let start = 0; start < on.length; start++) {
    if (index[start] || !on[start]) continue;
    const n = items.length + 1;
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    index[start] = n;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      const x = i % width;
      const y = Math.floor(i / width);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
      const near = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1];
      for (const j of near) {
        if (j < 0 || index[j] || !on[j]) continue;
        index[j] = n;
        stack.push(j);
      }
    }
    const bounds = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
    items.push({ id: `${idPrefix}_${n}`, tags: [], bounds, center: { x: x0 + Math.floor(bounds.width / 2), y: y0 + Math.floor(bounds.height / 2) } });
  }
  return { width, height, items, index };
}
