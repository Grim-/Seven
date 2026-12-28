import { cloneMap, resampleMap } from './map'
import type { MapValue, ShapeCollection, ShapeItem } from './values'

/** A shape moved by (dx, dy): its bounds and centre. */
export const movedShape = (item: ShapeItem, dx: number, dy: number): ShapeItem => ({
  ...item,
  bounds: { ...item.bounds, x: item.bounds.x + dx, y: item.bounds.y + dy },
  ...(item.center ? { center: { x: item.center.x + dx, y: item.center.y + dy } } : {})
})

/** `map` with every shape moved by (dx, dy), as it is when the part of a larger map it is read from moves: nothing else changes. */
export function shiftShapes(map: MapValue, dx: number, dy: number): MapValue {
  if (!dx && !dy) return map
  return { ...map, collections: Object.fromEntries(Object.entries(map.collections).map(([k, c]) => [k, { ...c, items: c.items.map((item) => movedShape(item, dx, dy)) }])) }
}

/** The number a collection's shape at place `at` goes by, the same in every part cut from the map it was made in. */
export const shapeNumber = (c: ShapeCollection, at: number): number => c.items[at]?.number ?? at + 1

/** A collection's shape number on each cell (0 = none), as `shapeNumber` gives them. */
export const shapeNumbers = (c: ShapeCollection): Float32Array => Float32Array.from(c.index, (n) => (n > 0 ? shapeNumber(c, n - 1) : 0))

/** The shapes of a collection that still have cells in it, placed again from 1 (each keeping its number), moved by (dx, dy). */
export function keptShapes(c: ShapeCollection, index: Int32Array, width: number, height: number, dx: number, dy: number): ShapeCollection {
  const used = [...new Set(index)].filter((n) => n > 0).sort((a, b) => a - b)
  const renumber = new Map(used.map((n, k) => [n, k + 1]))
  const items = used.map((n) => ({ ...movedShape(c.items[n - 1], dx, dy), number: shapeNumber(c, n - 1) }))
  const ids = new Set(items.map((item) => item.id))
  return {
    width,
    height,
    items,
    index: index.map((n) => renumber.get(n) ?? 0),
    ...(c.links ? { links: c.links.filter((l) => ids.has(l.a) && ids.has(l.b)) } : {})
  }
}

/** The part of a Map from (column, row), `width` × `height`, kept to the map: every value of it, its shapes moved with it. */
export function cropMap(map: MapValue, column: number, row: number, width: number, height: number): MapValue {
  const left = Math.max(0, Math.min(map.width - 1, column))
  const top = Math.max(0, Math.min(map.height - 1, row))
  const w = Math.max(1, Math.min(width, map.width - left))
  const h = Math.max(1, Math.min(height, map.height - top))
  const from = new Int32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) from[y * w + x] = (top + y) * map.width + left + x
  const part = resampleMap(map, from, w, h)
  return {
    ...part,
    collections: Object.fromEntries(Object.entries(part.collections).map(([k, c]) => [k, keptShapes(map.collections[k], c.index, w, h, -left, -top)]))
  }
}

/**
 * `target` with `part` written in at (column, row) wherever `where(i)` holds (i a cell of `part`): its channels, classes,
 * Tiles, Biomes and shapes. A channel or class only `part` has is added, with no value (NaN, class 0) on cells it never wrote.
 */
export function pasteMap(target: MapValue, part: MapValue, column: number, row: number, where: (i: number) => boolean): MapValue {
  const out = cloneMap(target)
  const size = out.width * out.height
  for (const k of Object.keys(part.channels)) out.channels[k] ??= new Float32Array(size).fill(Number.NaN)
  for (const k of Object.keys(part.categories)) out.categories[k] ??= new Int32Array(size)
  const added: Record<string, number> = {}
  for (const [k, c] of Object.entries(part.collections)) {
    const own = (out.collections[k] ??= { width: out.width, height: out.height, items: [], index: new Int32Array(size) })
    added[k] = own.items.length
    const taken = new Set(own.items.map((item) => item.id))
    const idOf = (id: string) => (taken.has(id) ? `${id}@${column},${row}` : id)
    const highest = own.items.reduce((most, _item, at) => Math.max(most, shapeNumber(own, at)), 0)
    own.items = [...own.items, ...c.items.map((item, at) => movedShape({ ...item, id: idOf(item.id), number: highest + shapeNumber(c, at) }, column, row))]
    if (c.links) own.links = [...(own.links ?? []), ...c.links.map((l) => ({ ...l, a: idOf(l.a), b: idOf(l.b) }))]
  }
  for (let y = 0; y < part.height; y++) {
    for (let x = 0; x < part.width; x++) {
      const i = y * part.width + x
      const c = column + x
      const r = row + y
      if (!where(i) || c < 0 || r < 0 || c >= out.width || r >= out.height) continue
      const j = r * out.width + c
      for (const [k, v] of Object.entries(part.channels)) out.channels[k][j] = v[i]
      for (const [k, v] of Object.entries(part.categories)) out.categories[k][j] = v[i]
      out.tiles[j] = part.tiles[i]
      out.biome.id[j] = part.biome.id[i]
      out.biome.main[j] = part.biome.main[i]
      for (const [k, coll] of Object.entries(part.collections)) out.collections[k].index[j] = coll.index[i] ? coll.index[i] + added[k] : 0
    }
  }
  return out
}
