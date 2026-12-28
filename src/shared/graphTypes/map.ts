import type { MapValue, ShapeCollection } from './values'
import type { GridArea } from './graph'

/** Coast class codes kept in a Map's `coast` category (0 = not classed). Biome rules match them by name. */
export const COAST_CLASS: Record<string, number> = { sea: 1, shallows: 2, beach: 3, land: 4 }

/** A map of this size with no channels, every cell Empty and of no Biome. */
export function blankMap(width: number, height: number, seed: number): MapValue {
  const size = width * height
  return {
    width,
    height,
    seed,
    channels: {},
    primary: null,
    categories: {},
    tiles: new Int32Array(size),
    biome: { id: new Int32Array(size), main: new Int32Array(size) },
    collections: {},
    primaryCollection: null,
    attachments: {}
  }
}

const cloneShapes = (c: ShapeCollection): ShapeCollection => ({
  ...c,
  items: c.items.map((item) => ({ ...item })),
  index: c.index.slice(),
  ...(c.links ? { links: c.links.map((l) => ({ ...l })) } : {})
})

/**
 * `map` with every cell `i` taking what cell `from[i]` held: channels, categories, tiles (and whether
 * each was stamped), biomes and shape membership all move together, so nothing is blended. The result is
 * `width` × `height` (the map's own size unless given), `from` holding one source cell per result cell (-1: Empty).
 */
export function resampleMap(map: MapValue, from: Int32Array, width = map.width, height = map.height): MapValue {
  const pick = <T extends Float32Array | Int32Array | Uint8Array>(src: T): T => {
    const out = new (src.constructor as new (length: number) => T)(from.length)
    for (let i = 0; i < out.length; i++) out[i] = from[i] >= 0 ? src[from[i]] : 0
    return out
  }
  return {
    ...map,
    width,
    height,
    channels: Object.fromEntries(Object.entries(map.channels).map(([k, v]) => [k, pick(v)])),
    categories: Object.fromEntries(Object.entries(map.categories).map(([k, v]) => [k, pick(v)])),
    tiles: pick(map.tiles),
    biome: { id: pick(map.biome.id), main: pick(map.biome.main) },
    collections: Object.fromEntries(Object.entries(map.collections).map(([k, v]) => [k, { ...cloneShapes(v), index: pick(v.index) }])),
    attachments: { ...map.attachments }
  }
}

/** A copy of `map` a node can change without touching the one wired in. */
export function cloneMap(map: MapValue): MapValue {
  return {
    ...map,
    channels: Object.fromEntries(Object.entries(map.channels).map(([k, v]) => [k, v.slice()])),
    categories: Object.fromEntries(Object.entries(map.categories).map(([k, v]) => [k, v.slice()])),
    tiles: map.tiles.slice(),
    biome: { id: map.biome.id.slice(), main: map.biome.main.slice() },
    collections: Object.fromEntries(Object.entries(map.collections).map(([k, v]) => [k, cloneShapes(v)])),
    attachments: { ...map.attachments }
  }
}

/** How a map is turned, mirrored and scaled before it is used somewhere (a stamp). */
export interface MapTransform {
  /** Quarter turns clockwise, 0–3. */
  turns: number
  /** Mirrored left to right (before turning). */
  flip: boolean
  /** Size multiplier; cells are copied, never blended. */
  scale: number
}

export const NO_TRANSFORM: MapTransform = { turns: 0, flip: false, scale: 1 }

/** The size a `width` × `height` map comes out at once scaled and turned as `t` says. */
export function transformedSize(width: number, height: number, t: MapTransform): { width: number; height: number } {
  const sw = Math.max(1, Math.round(width * t.scale))
  const sh = Math.max(1, Math.round(height * t.scale))
  return Math.round(t.turns) % 2 ? { width: sh, height: sw } : { width: sw, height: sh }
}

/** Quarter turns, 0–3. */
const quarterTurns = (t: MapTransform): number => ((Math.round(t.turns) % 4) + 4) % 4

/** Whether `t` leaves a map as it is. */
export const keepsMap = (t: MapTransform): boolean => !quarterTurns(t) && !t.flip && t.scale === 1

/** The cell of a `width` × `height` map that cell (x, y) of it, turned as `t` says, shows: nearest cell, so every material stays whole. */
function sourceCell(width: number, height: number, t: MapTransform, x: number, y: number): [number, number] {
  const turns = quarterTurns(t)
  const sw = Math.max(1, Math.round(width * t.scale))
  const sh = Math.max(1, Math.round(height * t.scale))
  const [u0, v] = turns === 1 ? [y, sh - 1 - x] : turns === 2 ? [sw - 1 - x, sh - 1 - y] : turns === 3 ? [sw - 1 - y, x] : [x, y]
  const u = t.flip ? sw - 1 - u0 : u0
  return [Math.min(width - 1, Math.floor((u * width) / sw)), Math.min(height - 1, Math.floor((v * height) / sh))]
}

/** The part of a `width` × `height` map that part `area` of it, turned as `t` says, shows: what to read for that part. */
export function transformedArea(width: number, height: number, t: MapTransform, area: GridArea): GridArea {
  const corners = [
    sourceCell(width, height, t, area.column, area.row),
    sourceCell(width, height, t, area.column + area.columns - 1, area.row),
    sourceCell(width, height, t, area.column, area.row + area.rows - 1),
    sourceCell(width, height, t, area.column + area.columns - 1, area.row + area.rows - 1)
  ]
  const c0 = Math.min(...corners.map((c) => c[0]))
  const r0 = Math.min(...corners.map((c) => c[1]))
  return { column: c0, row: r0, columns: Math.max(...corners.map((c) => c[0])) - c0 + 1, rows: Math.max(...corners.map((c) => c[1])) - r0 + 1 }
}

/**
 * Part `area` of a `width` × `height` map turned as `t` says, from `part`: a part of that map with its top-left cell at
 * `at`, holding every cell the area shows (`transformedArea`).
 */
export function transformMapPart(part: MapValue, at: { column: number; row: number }, width: number, height: number, t: MapTransform, area: GridArea): MapValue {
  const from = new Int32Array(area.columns * area.rows)
  for (let y = 0; y < area.rows; y++) {
    for (let x = 0; x < area.columns; x++) {
      const [sx, sy] = sourceCell(width, height, t, area.column + x, area.row + y)
      from[y * area.columns + x] = (sy - at.row) * part.width + (sx - at.column)
    }
  }
  return resampleMap(part, from, area.columns, area.rows)
}

/** `map` scaled, mirrored and turned as `t` says, nearest cell for each, so every material stays whole. */
export function transformMap(map: MapValue, t: MapTransform): MapValue {
  if (keepsMap(t)) return map
  const { width, height } = transformedSize(map.width, map.height, t)
  return transformMapPart(map, { column: 0, row: 0 }, map.width, map.height, t, { column: 0, row: 0, columns: width, rows: height })
}
