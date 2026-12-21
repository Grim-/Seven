import type { MapValue, ShapeCollection } from './values'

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
 * each was stamped), biomes and shape membership all move together, so nothing is blended.
 */
export function resampleMap(map: MapValue, from: Int32Array): MapValue {
  const pick = <T extends Float32Array | Int32Array | Uint8Array>(src: T): T => {
    const out = src.slice() as T
    for (let i = 0; i < out.length; i++) out[i] = from[i] >= 0 ? src[from[i]] : 0
    return out
  }
  return {
    ...map,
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
