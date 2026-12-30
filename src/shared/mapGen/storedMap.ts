import { cropMap, type BiomeField, type GraphValue, type Grid, type GridArea, type MapValue, type ShapeCollection } from '../graphTypes'
import type { MapGraphResult } from './nodes/result'
import { findLayer, type MapData, type MapLayer, type MapLayerData } from '../maps'
import { areaFrom0, sameArea } from '../mapLayers/area'
import { COLLISION_CHUNK } from '../mapLayers/chunk'
import { movedShape, shiftShapes, type ShapeItem } from '../graphTypes'
import { edgeCut } from '../mapLayers/chunkCut'
import type { ChunkGrid } from '../mapLayers/chunkGrid'
import { typedGrid } from '../mapLayers/typedGrid'
import { StreamedJson, type JsonWriter } from '../jsonStream'

/**
 * What a generator made, kept with the map it was written onto exactly as it was made: its Map (every channel,
 * class grid, Tile, Biome, shape collection and attachment, bit for bit), anchors, terrain picks and name.
 * Typed arrays are kept as their bytes in base64.
 */
export interface StoredMap {
  /** The generator's result, every typed array in it written as `{ $typed, b64 }`. */
  made: unknown
}

const TYPED = {
  f32: Float32Array,
  f64: Float64Array,
  i32: Int32Array,
  u32: Uint32Array,
  i16: Int16Array,
  u16: Uint16Array,
  i8: Int8Array,
  u8: Uint8Array
} as const
type TypedName = keyof typeof TYPED
type Typed = InstanceType<(typeof TYPED)[TypedName]>

const typedName = (v: unknown): TypedName | null => {
  for (const [name, Ctor] of Object.entries(TYPED)) if (v instanceof Ctor) return name as TypedName
  return null
}

function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

function fromBase64(b64: string): Uint8Array {
  const text = atob(b64)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function encode(v: unknown): unknown {
  const name = typedName(v)
  if (name) {
    const typed = v as Typed
    return { $typed: name, b64: toBase64(new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength)) }
  }
  if (Array.isArray(v)) return v.map(encode)
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]))
  return v
}

function decode(v: unknown): unknown {
  if (isObj(v) && typeof v.$typed === 'string' && typeof v.b64 === 'string' && v.$typed in TYPED) {
    const Ctor = TYPED[v.$typed as TypedName]
    const bytes = fromBase64(v.b64)
    if (bytes.byteLength % Ctor.BYTES_PER_ELEMENT !== 0) return null
    return new Ctor(bytes.buffer as ArrayBuffer, 0, bytes.byteLength / Ctor.BYTES_PER_ELEMENT)
  }
  if (Array.isArray(v)) return v.map(decode)
  if (isObj(v)) return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__' && k !== 'constructor').map(([k, x]) => [k, decode(x)]))
  return v
}

/** Each kept result read once: kept results are never changed, so what was read stays right. Never change what this gives. */
const read = new WeakMap<StoredMap, MapGraphResult | null>()

/**
 * A generator's result as it is kept with its map. It is written out only when first read; a map keeps it a chunk at a
 * time (`splitMade`), and a change to part of it is made on that part's chunks alone (`readMadeWindow`, `writeMadeWindow`).
 */
export function storeMade(made: MapGraphResult): StoredMap {
  let written: unknown
  const stored = {} as StoredMap
  Object.defineProperty(stored, 'made', { enumerable: true, get: () => (written ??= encode(made)) })
  read.set(stored, made)
  return stored
}

/** Per kept result read or split, its split: a chunk part in it holds that result's cells there. */
const resultSplits = new WeakMap<MapGraphResult, MadeSplit>()
/** Per outline split from a kept result (`splitMade`), that kept result: a made map put together after the outline is put together after it. */
const headers = new WeakMap<StoredMap, StoredMap>()

const gridOf = <T extends Typed>(v: unknown, Ctor: new (...a: never[]) => T, size: number): v is T => v instanceof Ctor && v.length === size
const allGrids = <T extends Typed>(v: unknown, Ctor: new (...a: never[]) => T, size: number): v is Record<string, T> =>
  isObj(v) && Object.values(v).every((g) => gridOf(g, Ctor, size))

function isCollection(v: unknown): v is ShapeCollection {
  return isObj(v) && typeof v.width === 'number' && typeof v.height === 'number' && Array.isArray(v.items) && v.index instanceof Int32Array
}

const isGrid = (v: unknown): v is Grid => isObj(v) && typeof v.width === 'number' && typeof v.height === 'number' && gridOf(v.values, Float32Array, v.width * v.height)
const isNames = (v: unknown): v is Record<string, string> => isObj(v) && Object.values(v).every((x) => typeof x === 'string')

/** The map layers among `layers` (inside groups and each other too) that keep a made Map. */
export function madeLayers(layers: readonly MapLayer[]): MapLayerData[] {
  return layers.flatMap((l) => {
    const own = 'made' in l && l.made ? [l] : []
    return 'layers' in l ? [...own, ...madeLayers(l.layers)] : own
  })
}

/**
 * The map layer a reference to `map` reads its made Map from: the map inside it named `inside` (at any depth), else its
 * only made map. `layer` is null with `issue` saying why when there is none to read; both null when `map` keeps no made
 * map and none was named (it may still be made again from its own graph).
 */
export function madeLayerOf(map: MapData, inside?: string): { layer: MapLayerData | null; issue: string | null } {
  if (inside) {
    const found = findLayer(map.layers, inside)
    if (!found) return { layer: null, issue: `${map.name} holds no such map any more` }
    if (!('made' in found) || !found.made) return { layer: null, issue: `${found.name} in ${map.name} was never generated, so it has no values behind its tiles to read` }
    return { layer: found, issue: null }
  }
  const layers = madeLayers(map.layers)
  if (layers.length > 1) return { layer: null, issue: `${map.name} holds ${layers.length} made maps (${layers.map((l) => l.name).join(', ')}): pick the one inside it to read` }
  return { layer: layers[0] ?? null, issue: null }
}

/**
 * What a generator made, kept with a map, checked whole; null when it is missing, not whole (never patched up), or held
 * only in part (some of its chunks not read). A change to part of it reads that part (`readMadeWindow`). Shared between
 * readers: copy before changing it (`cloneMap`).
 */
export function readStoredMade(raw: StoredMap | undefined): MapGraphResult | null {
  if (!raw) return null
  if (read.has(raw)) return read.get(raw) ?? null
  const split = pieces.get(raw)
  if (split && !holdsEvery(split)) return null
  const made = split ? madeFrom(joinTree(split, priors.get(raw))) : madeFrom(decode(raw.made))
  priors.delete(raw)
  read.set(raw, made)
  if (made && split) resultSplits.set(made, split)
  return made
}

/** A kept made map as a map layer keeps it when cleaned: the same one (so what was read or joined of it stays), else its stored form. */
export function cleanStoredMade(raw: unknown): StoredMap | undefined {
  if (!isObj(raw)) return undefined
  const kept = raw as unknown as StoredMap
  if (read.has(kept) || pieces.has(kept) || headers.has(kept)) return kept
  return kept.made === undefined ? undefined : { made: kept.made }
}

/** Marks a grid (a typed array the size of the made Map) taken out of a made map's outline, kept a chunk at a time. */
const GRID = '$grid'

type Path = (string | number)[]
type TypedCtor = (typeof TYPED)[TypedName]
type Size = { width: number; height: number }

/** The made Map's size (`map.width` × `map.height`) in a made tree, encoded or not; null when it has none. */
function madeSize(tree: unknown): Size | null {
  const map = isObj(tree) && isObj(tree.map) ? tree.map : null
  const { width, height } = map ?? {}
  return Number.isInteger(width) && Number.isInteger(height) && (width as number) > 0 && (height as number) > 0 ? { width: width as number, height: height as number } : null
}

/** The chunk keys over a made Map of a size, row by row. */
function madeKeys(size: Size): string[] {
  const keys: string[] = []
  for (let cy = 0; cy * COLLISION_CHUNK < size.height; cy++) for (let cx = 0; cx * COLLISION_CHUNK < size.width; cx++) keys.push(`${cx},${cy}`)
  return keys
}

/** Where chunk `key` lies in a made Map of a size: its corner and size, in cells; null when it lies outside. */
function madeChunk(size: Size, key: string): { c0: number; r0: number; w: number; h: number } | null {
  const m = /^(\d+),(\d+)$/.exec(key)
  if (!m) return null
  const c0 = Number(m[1]) * COLLISION_CHUNK
  const r0 = Number(m[2]) * COLLISION_CHUNK
  if (c0 >= size.width || r0 >= size.height) return null
  return { c0, r0, w: Math.min(COLLISION_CHUNK, size.width - c0), h: Math.min(COLLISION_CHUNK, size.height - r0) }
}

/**
 * A made tree (decoded) with every grid in it taken out as a placeholder, and those grids by path. A grid is a typed
 * array of one value per cell of a Map `size` big, inside a part laid out on it (the nearest part around it with a
 * `width` and `height` has that size).
 */
function takeGrids(v: unknown, size: Size, path: Path, out: { path: Path; grid: Typed }[], onGrid = false): unknown {
  const name = typedName(v)
  if (name) {
    if (!onGrid || (v as Typed).length !== size.width * size.height) return v
    out.push({ path, grid: v as Typed })
    return { [GRID]: name }
  }
  if (Array.isArray(v)) return v.map((x, i) => takeGrids(x, size, [...path, i], out, onGrid))
  if (isObj(v)) {
    const sized = typeof v.width === 'number' && typeof v.height === 'number'
    const on = sized ? v.width === size.width && v.height === size.height : onGrid
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, takeGrids(x, size, [...path, k], out, on)]))
  }
  return v
}

const isPlaceholder = (v: unknown): v is Record<typeof GRID, TypedName> => isObj(v) && typeof v[GRID] === 'string' && v[GRID] in TYPED

/** Every grid placeholder in a made outline (decoded), by path. */
function placeholders(v: unknown, path: Path, out: { path: Path; name: TypedName }[]): void {
  if (Array.isArray(v)) v.forEach((x, i) => placeholders(x, [...path, i], out))
  else if (isObj(v)) {
    if (isPlaceholder(v)) out.push({ path, name: v[GRID] })
    else for (const [k, x] of Object.entries(v)) placeholders(x, [...path, k], out)
  }
}

/**
 * Gives every part of a made outline (decoded) that is laid out on its grid (the Map, a shape collection, the anchors:
 * each with a `width` and `height` and a grid of its own) the size `to` in place of `from`.
 */
function resizeGridOwners(v: unknown, from: Size, to: Size): void {
  if (Array.isArray(v)) v.forEach((x) => resizeGridOwners(x, from, to))
  else if (isObj(v) && !isPlaceholder(v)) {
    if (v.width === from.width && v.height === from.height && Object.values(v).some(isPlaceholder)) {
      v.width = to.width
      v.height = to.height
    }
    for (const x of Object.values(v)) resizeGridOwners(x, from, to)
  }
}

const pathKey = (path: Path) => JSON.stringify(path)

function setAt(tree: unknown, path: Path, value: unknown): void {
  let at = tree as Record<string | number, unknown>
  for (const step of path.slice(0, -1)) at = at[step] as Record<string | number, unknown>
  at[path[path.length - 1]] = value
}

/** A grid with nothing in it: every value NaN for a grid of fractions, 0 for one of whole numbers. */
function emptyGrid(name: TypedName, cells: number): Typed {
  const grid = new TYPED[name](cells)
  if (grid instanceof Float32Array || grid instanceof Float64Array) grid.fill(Number.NaN)
  return grid
}

/** A made map split for keeping by chunk: its outline (every grid a placeholder) and, per chunk key, each grid's cells in it. */
export interface MadeSplit {
  outline: StoredMap
  chunks: Record<string, Record<string, unknown>>
}

/** Each kept result split once (see `read`). */
const splits = new WeakMap<StoredMap, MadeSplit>()

/**
 * A made map split for keeping by chunk (see `MadeSplit`): what a complete map keeps of it in its outline, and in each of
 * its chunks the grids' cells there, row by row. One put together from chunks (`joinMade`) is split as it was put
 * together (only the chunks it holds); one with no grid, or already only an outline, is all outline. A chunk part may
 * leave a grid out: there, that grid is empty (`emptyGrid`).
 */
export function splitMade(stored: StoredMap): MadeSplit {
  const known = splits.get(stored) ?? pieces.get(stored)
  if (known) return known
  const result = read.get(stored)
  const tree = result ?? decode(stored.made)
  const size = madeSize(tree)
  const grids: { path: Path; grid: Typed }[] = []
  const outline = size ? takeGrids(tree, size, [], grids) : tree
  const chunks: MadeSplit['chunks'] = {}
  if (size && grids.length) {
    for (const key of madeKeys(size)) {
      const { c0, r0, w, h } = madeChunk(size, key)!
      const part: Record<string, unknown> = {}
      for (const { path, grid } of grids) part[pathKey(path)] = encode(cutOf(grid, size.width, c0, r0, w, h))
      chunks[key] = part
    }
  }
  const split = { outline: grids.length ? { made: encode(outline) } : stored, chunks }
  splits.set(stored, split)
  if (result) {
    resultSplits.set(result, split)
    if (split.outline !== stored) headers.set(split.outline, stored)
  }
  return split
}

/**
 * What a generator made, split for keeping by chunk a chunk at a time: its outline (what the complete map keeps), and
 * each chunk's part (its grids' cells there), cut only when asked for; null for a chunk outside it or a made map with no grids.
 */
export function madeByChunk(made: MapGraphResult): { outline: StoredMap; part(key: string): Record<string, unknown> | null } {
  const size = madeSize(made)
  const grids: { path: Path; grid: Typed }[] = []
  const outline = size ? takeGrids(made, size, [], grids) : made
  if (!size || !grids.length) return { outline: storeMade(made), part: () => null }
  return {
    outline: { made: encode(outline) },
    part: (key) => {
      const at = madeChunk(size, key)
      if (!at) return null
      return Object.fromEntries(grids.map(({ path, grid }) => [pathKey(path), encode(cutOf(grid, size.width, at.c0, at.r0, at.w, at.h))]))
    }
  }
}

/** The cells of a grid (rows of `width`) in an area: its corner `c0`, `r0` and size `w` × `h`, row by row. */
function cutOf(grid: Typed, width: number, c0: number, r0: number, w: number, h: number): Typed {
  const cut = new (grid.constructor as TypedCtor)(w * h)
  for (let r = 0; r < h; r++) cut.set(grid.subarray((r0 + r) * width + c0, (r0 + r) * width + c0 + w) as never, r * w)
  return cut
}

/** Whether `was` (a grid as read) is the same kind of grid as `now`, bit for bit. */
function sameCells(was: unknown, now: Typed): boolean {
  if (typedName(was) !== typedName(now) || (was as Typed).byteLength !== now.byteLength) return false
  const a = new Uint8Array((was as Typed).buffer, (was as Typed).byteOffset, now.byteLength)
  const b = new Uint8Array(now.buffer, now.byteOffset, now.byteLength)
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false
  return true
}

/** The grid at `path` in a made tree or result; null when there is none. */
function gridAt(tree: unknown, path: Path): Typed | null {
  let at: unknown = tree
  for (const step of path) at = isObj(at) || Array.isArray(at) ? (at as Record<string | number, unknown>)[step] : undefined
  return typedName(at) ? (at as Typed) : null
}

/** Kept results put together from an outline and some of its chunks (`joinMade`), read only when asked for. */
const pieces = new WeakMap<StoredMap, MadeSplit>()
/** Per kept result put together and not read yet, the last one read it was put together after: its chunks still the same are copied from it, not read again. */
const priors = new WeakMap<StoredMap, StoredMap>()

/**
 * A made map put together from its outline and the grids' cells in some of its chunks (by chunk key): nothing is read
 * until it is (`readStoredMade` once every chunk is there, `readMadeWindow` for a part). With none, it is the outline.
 * `after`: the made map it was put together after (the layer's made map before a chunk was read or changed): the
 * chunks they share are copied from it, if it was read whole, rather than read again.
 */
export function joinMade(outline: StoredMap, chunks: Record<string, Record<string, unknown>>, after?: StoredMap): StoredMap {
  if (!Object.keys(chunks).length) return outline
  const split = { outline, chunks }
  const stored = {} as StoredMap
  let written: unknown
  // Written out whole only when whole, as it was kept (its tree as stored, not as read); held in part, only its outline
  // (its chunks are kept by chunk).
  Object.defineProperty(stored, 'made', {
    enumerable: true,
    get: () => (written ??= holdsEvery(split) ? encode(joinTree(split, undefined)) : split.outline.made)
  })
  pieces.set(stored, split)
  // Only the last one read is kept, so made maps put together one after another never hold on to each other.
  const prior = after && (read.has(after) ? after : (priors.get(after) ?? headers.get(after)))
  if (prior) priors.set(stored, prior)
  return stored
}

/**
 * What `joinMade(splitMade(made).outline, chunks)` writes as JSON (`made` a complete map's own made outline; `keys` its
 * chunks in order, `chunkOf` each one's made part, read when asked), written a chunk at a time: a made map holding
 * every chunk writes each grid row by row, holding one band of chunks at a time (`most` chunks at most; past that
 * each row reads its chunks again).
 */
export function streamedJoinedMade(made: unknown, keys: readonly string[], chunkOf: (key: string) => unknown, most: number): StreamedJson {
  return new StreamedJson((out) => {
    if (!isObj(made)) return out.value(undefined)
    const was = splitMade(made as unknown as StoredMap)
    const own = new Set(Object.keys(was.chunks))
    const given = new Set([...own, ...keys.filter((key) => isObj(chunkOf(key)))])
    if (!given.size) return out.value(was.outline)
    const tree = decode(was.outline.made)
    const size = madeSize(tree)
    const across = size ? Math.ceil(size.width / COLLISION_CHUNK) : 0
    const down = size ? Math.ceil(size.height / COLLISION_CHUNK) : 0
    const every = !size || [...given].filter((key) => madeChunk(size, key)).length === across * down
    if (!every) return out.value({ made: was.outline.made })
    const holes: { path: Path; name: TypedName }[] = []
    placeholders(tree, [], holes)
    const encoded = encode(tree)
    const partOf = (key: string) => {
      const part = own.has(key) ? was.chunks[key] : chunkOf(key)
      if (!isObj(part)) throw new Error(`Made map chunk ${key} isn't held.`)
      return part
    }
    if (size) for (const { path, name } of holes) setAt(encoded, path, new StreamedJson((into) => writeGrid(into, size, name, pathKey(path), partOf, across <= most)))
    out.value({ made: encoded })
  })
}

/** A grid as `encode` writes it (`{ $typed, b64 }`), its cells row by row from the chunks (`partOf`), a band of chunks at a time when `band` (else a row at a time). */
function writeGrid(out: JsonWriter, size: Size, name: TypedName, at: string, partOf: (key: string) => Record<string, unknown>, band: boolean): void {
  out.text(`{"$typed":${JSON.stringify(name)},"b64":"`)
  const bytes = new Base64Stream((text) => out.text(text))
  const held = new Map<string, Typed>()
  for (let row = 0; row < size.height; row++) {
    const cy = Math.floor(row / COLLISION_CHUNK)
    if (row % COLLISION_CHUNK === 0) held.clear()
    for (let cx = 0; cx * COLLISION_CHUNK < size.width; cx++) {
      const key = `${cx},${cy}`
      const { r0, w, h } = madeChunk(size, key)!
      const cut = held.get(key) ?? cutIn(partOf(key), at, name, key, w, h)
      if (band) held.set(key, cut)
      const line = cut.subarray((row - r0) * w, (row - r0) * w + w)
      bytes.push(new Uint8Array(line.buffer, line.byteOffset, line.byteLength))
    }
  }
  bytes.end()
  out.text('"}')
}

/** Base64 written as bytes come, exactly as `toBase64` writes them all at once: bytes are encoded three at a time, the rest kept for the next. */
class Base64Stream {
  private carry = new Uint8Array(0)

  constructor(private readonly write: (text: string) => void) {}

  push(bytes: Uint8Array): void {
    const all = this.carry.length ? concatBytes(this.carry, bytes) : bytes
    const whole = all.length - (all.length % 3)
    if (whole) this.write(toBase64(all.subarray(0, whole)))
    this.carry = all.slice(whole)
  }

  end(): void {
    if (this.carry.length) this.write(toBase64(this.carry))
    this.carry = new Uint8Array(0)
  }
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length)
  out.set(a)
  out.set(b, a.length)
  return out
}

/** Whether a made map put together from chunks holds every one of its chunks. */
function holdsEvery({ outline, chunks }: MadeSplit): boolean {
  const size = madeSize(decode(outline.made))
  return !size || madeKeys(size).every((key) => isObj(chunks[key]))
}

/**
 * The cells of chunk `key` of a grid named `name` in a chunk part: its cut, checked to fit (`w` × `h`), or an empty one
 * when the part leaves the grid out.
 */
function cutIn(part: Record<string, unknown>, at: string, name: TypedName, key: string, w: number, h: number): Typed {
  if (part[at] === undefined) return emptyGrid(name, w * h)
  const cut = decode(part[at])
  if (typedName(cut) !== name || (cut as Typed).length !== w * h) throw new Error(`Made map chunk ${key} does not fit its map.`)
  return cut as Typed
}

/**
 * A whole made map's tree (decoded) with its grids put back from its outline and every one of its chunks; a grid's
 * cells that don't fit it are refused. A chunk `prior` (a made map read whole) holds as it is is copied from it.
 */
function joinTree({ outline, chunks }: MadeSplit, prior: StoredMap | undefined): unknown {
  const tree = decode(outline.made)
  const size = madeSize(tree)
  const holes: { path: Path; name: TypedName }[] = []
  placeholders(tree, [], holes)
  if (!size || !holes.length) return tree
  const grids = holes.map(({ path, name }) => ({ path, name, key: pathKey(path), grid: new TYPED[name](size.width * size.height) as Typed }))
  const was = prior ? read.get(prior) : null
  const wasSplit = was ? resultSplits.get(was) : undefined
  const from = was && wasSplit && gridLayout(wasSplit.outline) === gridLayout(outline) ? grids.map(({ path }) => gridAt(was, path)) : null
  for (const key of madeKeys(size)) {
    const part = chunks[key]
    if (!isObj(part)) throw new Error(`Made map chunk ${key} isn't held.`)
    const { c0, r0, w, h } = madeChunk(size, key)!
    const copied = from && wasSplit!.chunks[key] === part
    grids.forEach(({ key: at, name, grid }, g) => {
      const source = copied ? from[g] : null
      const cut = source && source.constructor === grid.constructor && source.length === grid.length ? cutOf(source, size.width, c0, r0, w, h) : cutIn(part, at, name, key, w, h)
      for (let r = 0; r < h; r++) grid.set(cut.subarray(r * w, r * w + w) as never, (r0 + r) * size.width + c0)
    })
  }
  for (const { path, grid } of grids) setAt(tree, path, grid)
  return tree
}

/** Part of a made map, read from the chunks it reaches alone (`readMadeWindow`). */
/** Part of a kept made map as it crosses from the engine to the window: its top-left cell, and that part kept as its own made map (`storeMade`). */
export interface StoredMadeWindow {
  column: number
  row: number
  made: StoredMap
}

export interface MadeWindow {
  /** Its top-left cell in the made map: a chunk's corner. */
  column: number
  row: number
  /** The made map there, as a result its own size, its shapes placed in it. */
  made: MapGraphResult
}

/** What a graph is given of a made map over `area` (cells of the made map), cut from a window of it that holds the area. */
export function madeWindowValue(window: MadeWindow, area: GridArea): GraphValue {
  return { kind: 'map', map: cropMap(window.made.map, area.column - window.column, area.row - window.row, area.columns, area.rows) }
}

/**
 * The part of a kept made map over an area (cells, from its top-left), read from the chunks the area reaches and no
 * others: it starts at a chunk's corner and takes those chunks whole. Null when there is no made map, the area misses
 * it, or one of those chunks isn't held.
 */
export function readMadeWindow(raw: StoredMap | undefined, column: number, row: number, width: number, height: number): MadeWindow | null {
  if (!raw) return null
  const split = splitMade(raw)
  const tree = decode(split.outline.made)
  const size = madeSize(tree)
  if (!size) return null
  const span = windowSpan(size, column, row, width, height)
  if (!span) return null
  const holes: { path: Path; name: TypedName }[] = []
  placeholders(tree, [], holes)
  const keys = windowKeys(size, span)
  if (!keys.every((key) => isObj(split.chunks[key]))) return null
  // Sized while its grids are still placeholders: that is how what lies on them is told.
  resizeGridOwners(tree, size, span)
  for (const { path, name } of holes) {
    const grid = emptyGrid(name, span.width * span.height)
    for (const key of keys) {
      const { c0, r0, w, h } = madeChunk(size, key)!
      const cut = cutIn(split.chunks[key], pathKey(path), name, key, w, h)
      for (let r = 0; r < h; r++) grid.set(cut.subarray(r * w, r * w + w) as never, (r0 - span.row + r) * span.width + c0 - span.column)
    }
    setAt(tree, path, grid)
  }
  const made = madeFrom(tree)
  return made ? { column: span.column, row: span.row, made: { ...made, map: shiftShapes(made.map, -span.column, -span.row) } } : null
}

/** A kept made map's size (its Map's `width` × `height`), read without its grids; null when it has none. */
export function storedMadeSize(raw: StoredMap | undefined): Size | null {
  if (!raw) return null
  const result = read.get(raw)
  if (result) return { width: result.map.width, height: result.map.height }
  const split = pieces.get(raw) ?? splits.get(raw)
  return madeSize(split ? decode(split.outline.made) : raw.made)
}

/** Whether every chunk of a kept made map that an area (cells, from its top-left) reaches is held: true too when the area misses it. */
export function madeHeldOver(raw: StoredMap, column: number, row: number, width: number, height: number): boolean {
  const split = splitMade(raw)
  const size = madeSize(decode(split.outline.made))
  const span = size ? windowSpan(size, column, row, width, height) : null
  return !size || !span || windowKeys(size, span).every((key) => isObj(split.chunks[key]))
}

/** The chunks an area of a made map of a size reaches, as one area: from a chunk's corner, whole chunks; null when it misses the map. */
function windowSpan(size: Size, column: number, row: number, width: number, height: number): { column: number; row: number; width: number; height: number } | null {
  const c1 = Math.min(size.width, column + width)
  const r1 = Math.min(size.height, row + height)
  if (c1 <= Math.max(0, column) || r1 <= Math.max(0, row)) return null
  const c0 = Math.floor(Math.max(0, column) / COLLISION_CHUNK) * COLLISION_CHUNK
  const r0 = Math.floor(Math.max(0, row) / COLLISION_CHUNK) * COLLISION_CHUNK
  const right = Math.min(size.width, Math.ceil(c1 / COLLISION_CHUNK) * COLLISION_CHUNK)
  const bottom = Math.min(size.height, Math.ceil(r1 / COLLISION_CHUNK) * COLLISION_CHUNK)
  return { column: c0, row: r0, width: right - c0, height: bottom - r0 }
}

/** The keys of the chunks of a made map of a size inside an area of whole chunks (`windowSpan`). */
function windowKeys(size: Size, span: { column: number; row: number; width: number; height: number }): string[] {
  const keys: string[] = []
  const right = Math.min(size.width, span.column + span.width)
  const bottom = Math.min(size.height, span.row + span.height)
  for (let cy = Math.ceil(span.row / COLLISION_CHUNK); cy * COLLISION_CHUNK < bottom; cy++) {
    for (let cx = Math.ceil(span.column / COLLISION_CHUNK); cx * COLLISION_CHUNK < right; cx++) keys.push(`${cx},${cy}`)
  }
  return keys
}

/**
 * `raw` with part of it (as `readMadeWindow` read it, then changed) put back: only the chunks that part covers change
 * (one whose cells are all as they were stays the same object), and the outline takes what changed in it (shapes
 * added, a grid added). Throws when the part is not the size it was read at.
 */
export function writeMadeWindow(raw: StoredMap, window: MadeWindow): StoredMap {
  const split = splitMade(raw)
  const size = madeSize(decode(split.outline.made))
  const span = size ? windowSpan(size, window.column, window.row, window.made.map.width, window.made.map.height) : null
  if (!size || !span || span.column !== window.column || span.row !== window.row || span.width !== window.made.map.width || span.height !== window.made.map.height) {
    throw new Error('A part of a made map was put back at a size or place it was not read at.')
  }
  const result = { ...window.made, map: shiftShapes(window.made.map, span.column, span.row) }
  const grids: { path: Path; grid: Typed }[] = []
  const outline = takeGrids(result, span, [], grids)
  resizeGridOwners(outline, span, size)
  const encoded = encode(outline)
  const header = JSON.stringify(encoded) === JSON.stringify(split.outline.made) ? split.outline : { made: encoded }
  const chunks: MadeSplit['chunks'] = { ...split.chunks }
  for (const key of windowKeys(size, span)) {
    const { c0, r0, w, h } = madeChunk(size, key)!
    const part: Record<string, unknown> = {}
    const was = split.chunks[key]
    // Reading a grid costs far less than writing it out, so only the grids whose cells changed are written.
    for (const { path, grid } of grids) {
      const at = pathKey(path)
      const cut = cutOf(grid, span.width, c0 - span.column, r0 - span.row, w, h)
      part[at] = was?.[at] !== undefined && sameCells(decode(was[at]), cut) ? was[at] : encode(cut)
    }
    const names = Object.keys(part)
    chunks[key] = was && names.length === Object.keys(was).length && names.every((at) => part[at] === was[at]) ? was : part
  }
  return joinMade(header, chunks, raw)
}

/** The name a made map's grid has among its layer's grids (`StoredChunks.grids`): `made` and its path in the made map. */
const MADE_GRID = 'made'
const madeGridName = (path: Path) => MADE_GRID + pathKey(path)

/** Each chunk part's grids read (by path key), so a grid read twice from the same part is the same object. */
const cutsRead = new WeakMap<Record<string, unknown>, Map<string, Typed>>()

/** `into` with `values` written into it. */
function copyInto(into: Typed, values: ArrayLike<number>): Typed {
  for (let i = 0; i < into.length; i++) into[i] = values[i]
  return into
}

function cutRead(part: Record<string, unknown>, at: string, name: TypedName, key: string, w: number, h: number): Typed | null {
  if (part[at] === undefined) return null
  let cuts = cutsRead.get(part)
  if (!cuts) cutsRead.set(part, (cuts = new Map()))
  const known = cuts.get(at)
  if (known) return known
  const cut = cutIn(part, at, name, key, w, h)
  cuts.set(at, cut)
  return cut
}

/**
 * Each grid of a kept made map as a `ChunkGrid` over the chunks held (by name: `made` and its path), each chunk read
 * only when the grid is asked for; none when it has no grid. A chunk not held is not held in its grids.
 */
export function madeGrids(raw: StoredMap | undefined): Record<string, ChunkGrid<number>> {
  if (!raw) return {}
  const split = splitMade(raw)
  const tree = decode(split.outline.made)
  const size = madeSize(tree)
  if (!size) return {}
  const holes: { path: Path; name: TypedName }[] = []
  placeholders(tree, [], holes)
  const cut = edgeCut(size.width, size.height)
  const holds = (key: string) => isObj(split.chunks[key])
  const out: Record<string, ChunkGrid<number>> = {}
  for (const { path, name } of holes) {
    const at = pathKey(path)
    const cuts: Record<string, Typed> = {}
    for (const [key, part] of Object.entries(split.chunks)) {
      const chunk = isObj(part) ? madeChunk(size, key) : null
      const read = chunk ? cutRead(part, at, name, key, chunk.w, chunk.h) : null
      if (read) cuts[key] = read
    }
    out[madeGridName(path)] = typedGrid<Typed>(cut, TYPED[name], emptyGrid(name, 1)[0], cuts, holds)
  }
  return out
}

/**
 * `raw` with grids `madeGrids` gave (by name, changed) put back: only a chunk whose cells in a grid are no longer the
 * objects read from it is written again (a chunk a grid dropped leaves that grid out: it reads empty); the outline is
 * kept. Throws for a grid the made map hasn't, or one not its size.
 */
export function withMadeGrids(raw: StoredMap, grids: Record<string, ChunkGrid<number>>): StoredMap {
  const split = splitMade(raw)
  const tree = decode(split.outline.made)
  const size = madeSize(tree)
  const holes: { path: Path; name: TypedName }[] = []
  placeholders(tree, [], holes)
  const byName = new Map(holes.map((hole) => [madeGridName(hole.path), hole]))
  const chunks: MadeSplit['chunks'] = { ...split.chunks }
  let changed = false
  for (const [gridName, grid] of Object.entries(grids)) {
    const hole = byName.get(gridName)
    if (!hole || !size || !sameArea(grid.cut.area, areaFrom0(size.width, size.height))) throw new Error(`The made map has no grid ${gridName} of that size.`)
    const at = pathKey(hole.path)
    for (const key of madeKeys(size)) {
      const part = chunks[key]
      if (!isObj(part)) continue
      const { w, h } = madeChunk(size, key)!
      const now = grid.chunk(key)
      if (now === cutRead(split.chunks[key], at, hole.name, key, w, h)) continue
      const next: Record<string, unknown> = { ...part }
      if (now) {
        const cut = now instanceof TYPED[hole.name] ? (now as Typed) : copyInto(new TYPED[hole.name](now.length), now)
        next[at] = encode(cut)
        cutsRead.set(next, new Map([...(cutsRead.get(part) ?? []), [at, cut]]))
      } else delete next[at]
      chunks[key] = next
      changed = true
    }
  }
  return changed ? joinMade(split.outline, chunks, raw) : raw
}

/** Throws unless `chunks` (made map cells by chunk key, from an edit) fit the made map whose outline is `outline`: a part may leave a grid out, never hold one the map hasn't. */
export function checkMadeChunks(outline: unknown, chunks: Record<string, unknown>): void {
  const tree = isObj(outline) ? decode(outline.made) : null
  const size = madeSize(tree)
  const holes: { path: Path; name: TypedName }[] = []
  placeholders(tree, [], holes)
  const names = new Map(holes.map((h) => [pathKey(h.path), h.name]))
  for (const [key, part] of Object.entries(chunks)) {
    const at = size ? madeChunk(size, key) : null
    if (!at || !isObj(part)) throw new Error(`Made map chunk ${key} does not fit its map.`)
    if (!Object.keys(part).every((p) => names.has(p))) throw new Error(`Made map chunk ${key} holds a grid its map hasn't.`)
    for (const [p, cut] of Object.entries(part)) {
      const v = isObj(cut) ? cut : null
      const name = names.get(p)!
      if (!v || v.$typed !== name || typeof v.b64 !== 'string' || base64Bytes(v.b64) !== at.w * at.h * TYPED[name].BYTES_PER_ELEMENT) {
        throw new Error(`Made map chunk ${key} does not fit its map.`)
      }
    }
  }
}

/** How many bytes a base64 text holds. */
const base64Bytes = (b64: string) => Math.floor((b64.length * 3) / 4) - (/=*$/.exec(b64)?.[0].length ?? 0)

/** A made outline's size and grids: chunks split for one are the same objects for another only when equal. */
function gridLayout(outline: unknown): string {
  const tree = isObj(outline) ? decode(outline.made) : null
  const holes: { path: Path; name: TypedName }[] = []
  placeholders(tree, [], holes)
  return JSON.stringify([madeSize(tree), holes.map((h) => [pathKey(h.path), h.name]).sort((a, b) => a[0].localeCompare(b[0]))])
}

/**
 * What says how a made map's chunks are laid out: chunks kept for one mean the same for another only when equal. Only
 * its size: a grid added to it is empty in the chunks that leave it out.
 */
export function madeLayout(outline: unknown): string {
  return JSON.stringify(madeSize(isObj(outline) ? decode(outline.made) : null))
}

/**
 * Whether a made map as a file keeps it still holds its grids whole, as maps were kept before a made map was kept by
 * chunk: looked at without reading the grids.
 */
export function madeKeptWhole(stored: unknown): boolean {
  if (!isObj(stored)) return false
  const size = madeSize(stored.made)
  if (!size) return false
  const cells = size.width * size.height
  const whole = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.some(whole)
    if (!isObj(v)) return false
    if (typeof v.$typed === 'string' && v.$typed in TYPED && typeof v.b64 === 'string') return base64Bytes(v.b64) === cells * TYPED[v.$typed as TypedName].BYTES_PER_ELEMENT
    return Object.values(v).some(whole)
  }
  return whole(stored.made)
}

function madeFrom(made: unknown): MapGraphResult | null {
  if (!isObj(made)) return null
  const map = mapOf(made.map)
  if (!map || !(made.anchors === null || isGrid(made.anchors)) || !isNames(made.terrains) || typeof made.goBetween !== 'boolean' || typeof made.name !== 'string') return null
  return { map, anchors: made.anchors, terrains: made.terrains, goBetween: made.goBetween, name: made.name }
}

function mapOf(m: unknown): MapValue | null {
  if (!isObj(m)) return null
  const { width, height, seed } = m
  if (typeof width !== 'number' || typeof height !== 'number' || typeof seed !== 'number' || width < 1 || height < 1) return null
  const size = width * height
  const biome = m.biome as Partial<BiomeField> | undefined
  if (!gridOf(m.tiles, Int32Array, size) || !isObj(biome) || !gridOf(biome.id, Int32Array, size) || !gridOf(biome.main, Int32Array, size)) return null
  if (!allGrids(m.channels, Float32Array, size) || !allGrids(m.categories, Int32Array, size)) return null
  if (!isObj(m.collections) || !Object.values(m.collections).every(isCollection) || !isObj(m.attachments)) return null
  const primary = typeof m.primary === 'string' ? m.primary : null
  const primaryCollection = typeof m.primaryCollection === 'string' ? m.primaryCollection : null
  return {
    width,
    height,
    seed,
    channels: m.channels,
    primary,
    categories: m.categories,
    tiles: m.tiles,
    biome: { id: biome.id, main: biome.main },
    collections: m.collections as Record<string, ShapeCollection>,
    primaryCollection,
    attachments: m.attachments
  }
}

/** A made tree as a stream keeps it: the made Map's collections, each with its shapes kept apart. */
type StreamTree = { map: { collections: Record<string, Record<string, unknown>> } } & Record<string, unknown>

/**
 * What a generator makes, kept by chunk as it is made a part at a time (a graph run over one area after another): each
 * part gives the chunks it covers, and the outline gathers every shape any part had, by id, placed in the whole made map
 * and numbered in the order first met, so no part of it is ever held whole. Parts must agree on what they hold (the same
 * channels, classes and collections), as runs of one graph do.
 */
export class MadeStream {
  private tree: StreamTree | null = null
  private readonly shapes = new Map<string, { items: ShapeItem[]; numbers: Map<string, number>; links: Map<string, { a: string; b: string; length: number }> }>()
  private readonly prepared = new WeakMap<MadeWindow, { path: Path; grid: Typed }[]>()
  /** The outline as last given, and whether a part has added to it since (it is only remade then). */
  private given: StoredMap | null = null
  private grown = false

  constructor(private readonly size: Size) {}

  /** The part chunk `key` keeps, cut from a part of the result covering it; null for a chunk outside the made map. */
  chunk(window: MadeWindow, key: string): Record<string, unknown> | null {
    const at = madeChunk(this.size, key)
    if (!at) return null
    const grids = this.prepare(window)
    const width = window.made.map.width
    return Object.fromEntries(grids.map(({ path, grid }) => [pathKey(path), encode(cutOf(grid, width, at.c0 - window.column, at.r0 - window.row, at.w, at.h))]))
  }

  /**
   * The outline as made so far (what the complete map keeps beside its chunks, saved with each batch of them, so every
   * chunk saved fits it); null before any part. The same object until a part adds a shape or link.
   */
  outline(): StoredMap | null {
    if (!this.tree) return null
    if (this.given && !this.grown) return this.given
    this.grown = false
    const { map } = this.tree
    const collections = Object.fromEntries(
      Object.entries(map.collections).map(([name, c]) => {
        const own = this.shapes.get(name)
        return [name, { ...c, items: own?.items ?? [], ...(own?.links.size ? { links: [...own.links.values()] } : {}) }]
      })
    )
    this.given = { made: encode({ ...this.tree, map: { ...map, collections } }) }
    return this.given
  }

  /** A part's grids, its shapes numbered as the stream numbers them; the first part gives the outline its shape. */
  private prepare(window: MadeWindow): { path: Path; grid: Typed }[] {
    const known = this.prepared.get(window)
    if (known) return known
    const { column, row, made } = window
    const collections = Object.fromEntries(Object.entries(made.map.collections).map(([name, c]) => [name, { ...c, items: [], links: undefined, index: this.numbered(name, c, column, row) }]))
    const own = { width: made.map.width, height: made.map.height }
    const grids: { path: Path; grid: Typed }[] = []
    const tree = takeGrids({ ...made, map: { ...made.map, collections } }, own, [], grids) as StreamTree
    if (!this.tree) {
      resizeGridOwners(tree, own, this.size)
      this.tree = tree
    }
    this.prepared.set(window, grids)
    return grids
  }

  /** A part's shape numbers in a collection as the stream numbers them, each shape it meets first added (placed in the whole made map). */
  private numbered(name: string, c: ShapeCollection, column: number, row: number): Int32Array {
    let own = this.shapes.get(name)
    if (!own) this.shapes.set(name, (own = { items: [], numbers: new Map(), links: new Map() }))
    const kept = own
    const numbers = c.items.map((item) => {
      const known = kept.numbers.get(item.id)
      if (known !== undefined) return known
      kept.items.push(movedShape(item, column, row))
      this.grown = true
      kept.numbers.set(item.id, kept.items.length)
      return kept.items.length
    })
    for (const link of c.links ?? []) {
      const key = `${link.a}\u0000${link.b}`
      if (kept.links.has(key)) continue
      kept.links.set(key, link)
      this.grown = true
    }
    return c.index.map((n) => (n > 0 ? numbers[n - 1] : 0))
  }
}
