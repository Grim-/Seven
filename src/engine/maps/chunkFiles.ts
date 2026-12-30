import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { findMapLayerType, type ChunkVersions, type MapEdit, type StoredChunks } from '@shared/mapLayers'
import { isChunkKey } from '@shared/mapLayers/chunk'
import type { StreamedJoin } from '@shared/mapLayers/registry'
import { cleanMap, type MapData, type MapLayer } from '@shared/maps'
import type { CarriedFiles, EntryFiles } from '../library/packing'
import { readText, removePath, writeText } from '../util/fs'
import { dataRoot } from '../util/paths'

type Node = Record<string, unknown>

const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** A folder named for an id: the id itself when it is a plain name, else `~` and its bytes in hex. */
export const chunkFolderName = (id: string): string => (/^[A-Za-z0-9_-]+$/.test(id) ? id : '~' + Buffer.from(id).toString('hex'))

const fileName = (key: string) => key.replace(',', '_') + '.json'

/** The hash of each chunk file last read or written, so saving a map writes only the chunks that changed. */
const known = new Map<string, string>()

const hashOf = (text: string) => createHash('sha1').update(text).digest('hex')

const shown = (file: string) => path.relative(dataRoot, file).replace(/\\/g, '/') || file

/** Every stored layer whose type keeps parts of it by chunk, changed by `change`, at any depth. */
export function eachLayer(layers: unknown, change: (layer: Node, stored: StoredChunks) => Node): unknown {
  if (!Array.isArray(layers)) return layers
  return layers.map((l) => {
    if (!isNode(l)) return l
    const stored = findMapLayerType(String(l.kind))?.stored
    const next = stored ? change(l, stored) : l
    return Array.isArray(next.layers) ? { ...next, layers: eachLayer(next.layers, change) } : next
  })
}

/**
 * A map as it is kept in its file, its chunks taken out to `files` (by path inside the map's chunk folder): every layer
 * that keeps parts by chunk (a complete map's cells and collision, a tile layer's tiles) keeps one file per chunk in a
 * folder of its own, and lists the chunks it has.
 */
export function splitChunks(map: Node, files: Map<string, unknown>): Node {
  return {
    ...map,
    layers: eachLayer(map.layers, (l, stored) => {
      const { chunkFiles: _old, ...layer } = l
      const { kept, chunks } = stored.split(layer)
      const keys = Object.keys(chunks).sort()
      const folder = chunkFolderName(String(l.id))
      for (const key of keys) files.set(folder + '/' + fileName(key), chunks[key])
      return { ...kept, chunkFiles: keys }
    })
  }
}

function readChunkFile(file: string): unknown {
  if (!fs.existsSync(file)) throw new Error(`A map chunk is missing: ${shown(file)}. Restore it from a backup.`)
  const text = readText(file)
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (err) {
    throw new Error(`Could not read ${shown(file)}: it is not valid JSON (${err instanceof Error ? err.message : String(err)}).`)
  }
  known.set(file, hashOf(text))
  return value
}

/** A stored layer's own part and its chunks: those it still keeps inside itself, and the keys of those kept in files. */
function partsOf(layer: Node, stored: StoredChunks): { kept: Node; inline: Node; files: string[] } {
  const { chunkFiles, ...rest } = layer
  const { kept, chunks } = stored.split(rest)
  const files = Array.isArray(chunkFiles) ? chunkFiles.map(String) : []
  for (const key of [...files, ...Object.keys(chunks)]) if (!isChunkKey(key)) throw new Error(`Invalid map chunk ${key} in layer ${String(layer.id)}`)
  return { kept, inline: chunks, files }
}

/**
 * A stored map without its chunks, for reading it a chunk at a time: the map with every chunked part taken out, and per
 * layer kept by chunk the chunks it has (and a complete map's cells without their chunks, which can't stand on their own).
 * With `stamped`, each chunk's saved version too (its file's last change), and `version`, which changes whenever the
 * map or any chunk does; without it no chunk file is looked at.
 */
export function readOutline(map: unknown, dir: string, stamped: boolean): { map: unknown; layers: Record<string, { chunks: string[]; versions: Record<string, string>; cells?: unknown }>; version: string } {
  const layers: Record<string, { chunks: string[]; versions: Record<string, string>; cells?: unknown }> = {}
  if (!isNode(map)) return { map, layers, version: '' }
  const outline = {
    ...map,
    layers: eachLayer(map.layers, (l, stored) => {
      const { kept, inline, files } = partsOf(l, stored)
      const { cells, ...own } = kept
      const folder = path.join(dir, chunkFolderName(String(l.id)))
      const versions: Record<string, string> = {}
      if (stamped) {
        for (const [key, part] of Object.entries(inline)) versions[key] = hashOf(JSON.stringify(part))
        for (const key of files) versions[key] = fileVersion(path.join(folder, fileName(key)))
      }
      const chunks = [...new Set([...files, ...Object.keys(inline)])].sort()
      layers[String(l.id)] = { chunks, versions, ...(cells === undefined ? {} : { cells }) }
      return own
    })
  }
  const version = stamped ? createHash('sha1').update(JSON.stringify(map)).update(JSON.stringify(layers)).digest('hex') : ''
  return { map: outline, layers, version }
}

/** Some chunks of a stored map (per layer id, by chunk key), read from their files in `dir` or from the map's own file; chunks it doesn't have are left out. */
export function readChunkParts(map: unknown, dir: string, want: Record<string, string[]>): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {}
  if (!isNode(map)) return out
  eachLayer(map.layers, (l, stored) => {
    const id = String(l.id)
    const keys = want[id]
    if (!keys?.length) return l
    const { inline, files } = partsOf(l, stored)
    const filed = new Set(files)
    const folder = path.join(dir, chunkFolderName(id))
    const parts: Record<string, unknown> = {}
    for (const key of keys) {
      if (!isChunkKey(key)) throw new Error(`Invalid map chunk ${key} in layer ${id}`)
      if (filed.has(key)) parts[key] = readChunkFile(path.join(folder, fileName(key)))
      else if (inline[key] !== undefined) parts[key] = inline[key]
    }
    out[id] = parts
    return l
  })
  return out
}

function writeIfChanged(file: string, value: unknown): void {
  const text = JSON.stringify(value)
  const hash = hashOf(text)
  if (!known.has(file) && fs.existsSync(file)) known.set(file, hashOf(readText(file)))
  if (known.get(file) === hash && fs.existsSync(file)) return
  fs.mkdirSync(path.dirname(file), { recursive: true })
  writeText(file, text)
  known.set(file, hash)
}

/** Where chunk `key` of layer `layer` of a map whose chunks are in `dir` is kept. */
export const chunkFile = (dir: string, layer: string, key: string): string => {
  if (!isChunkKey(key)) throw new Error(`Invalid map chunk ${key} in layer ${layer}`)
  return path.join(dir, chunkFolderName(layer), fileName(key))
}

/** A chunk file's saved version: when it was last written. */
export const fileVersion = (file: string): string => (fs.existsSync(file) ? String(fs.statSync(file).mtimeMs) : 'missing')

/** The saved version (as `readOutline` stamps it) of each chunk an edit wrote; those it emptied are left out. */
export function writtenVersions(dir: string, parts: ChunkParts): ChunkVersions {
  const out: ChunkVersions = {}
  for (const [layer, keys] of Object.entries(parts)) {
    out[layer] = Object.fromEntries(Object.entries(keys).flatMap(([key, part]) => (part === null ? [] : [[key, fileVersion(chunkFile(dir, layer, key))]])))
  }
  return out
}

/** Writes one chunk's part to its file (only if it changed), for a one-time conversion of how chunks are kept. */
export function writeChunkFile(dir: string, layer: string, key: string, part: unknown): void {
  writeIfChanged(chunkFile(dir, layer, key), part)
}

/** Takes away every file and folder in `dir` that `kept` (paths inside it) does not list. */
function prune(dir: string, kept: ReadonlySet<string>): void {
  if (!fs.existsSync(dir)) return
  const folders = new Set([...kept].map((p) => p.split('/')[0]))
  for (const folder of fs.readdirSync(dir)) {
    const at = path.join(dir, folder)
    if (!folders.has(folder)) {
      forget(at)
      removePath(at)
      continue
    }
    for (const name of fs.readdirSync(at)) {
      if (kept.has(folder + '/' + name)) continue
      known.delete(path.join(at, name))
      removePath(path.join(at, name))
    }
  }
  if (!kept.size) removeChunks(dir)
}

function forget(dir: string): void {
  const inside = dir + path.sep
  for (const file of known.keys()) if (file.startsWith(inside)) known.delete(file)
}

/** Writes a map's chunk files into `dir` (only those that changed; chunks it no longer has go) and returns what its own file keeps. */
export function writeChunks(map: unknown, dir: string): unknown {
  if (!isNode(map)) return map
  const files = new Map<string, unknown>()
  const kept = splitChunks(map, files)
  for (const [rel, chunk] of files) writeIfChanged(path.join(dir, ...rel.split('/')), chunk)
  prune(dir, new Set(files.keys()))
  return kept
}

/** Per layer id, the chunks changed in an edit by chunk key: the chunk's new part, or null where it is now empty. */
export type ChunkParts = Record<string, Record<string, unknown>>

/** Chunks asked for by a window, checked: per layer id, a list of chunk keys. */
export function checkedWant(want: unknown): Record<string, string[]> {
  const listed = Object.entries(isNode(want) ? want : {})
  if (!listed.every(([, keys]) => Array.isArray(keys) && keys.every(isChunkKey))) {
    throw new Error('Map chunks are asked for by layer id, as lists of chunk keys.')
  }
  return Object.fromEntries(listed) as Record<string, string[]>
}

/** An edit's changed chunks from a window, checked for their shape: per layer id, parts by chunk key (each layer checks its own parts when written). */
export function checkedParts(parts: unknown): ChunkParts {
  if (!isNode(parts) || !Object.values(parts).every(isNode)) throw new Error('A map edit gives its changed chunks per layer id, by chunk key.')
  for (const keys of Object.values(parts)) for (const key of Object.keys(keys as Node)) if (!isChunkKey(key)) throw new Error(`Invalid map chunk ${key}`)
  return parts as ChunkParts
}

/** An edit's cells (each complete map's, without their chunks) from a window, checked for their shape: per layer id. */
export function checkedCells(cells: unknown): Record<string, unknown> {
  if (cells === undefined) return {}
  if (!isNode(cells) || !Object.values(cells).every(isNode)) throw new Error("A map edit gives each complete map's cells per layer id.")
  return cells
}

/** Every chunk an edit writes, per layer id by chunk key: its `parts`, and any its outline still keeps itself (as `writeChunkParts` writes them). */
export function givenParts(outline: unknown, cells: Record<string, unknown>, parts: ChunkParts): ChunkParts {
  if (!isNode(outline)) throw new Error('A map edit needs the map.')
  const given: ChunkParts = { ...parts }
  eachLayer(outline.layers, (l, kind) => {
    const id = String(l.id)
    const { inline } = partsOf(cells[id] === undefined ? l : { ...l, cells: cells[id] }, kind)
    if (Object.keys(inline).length) given[id] = { ...inline, ...(parts[id] ?? {}) }
    return l
  })
  return given
}

/** Throws unless every chunk an edit gives (`parts`, and any its outline still keeps itself) fits its layer; nothing is read or written. */
export function checkChunkParts(outline: unknown, cells: Record<string, unknown>, parts: ChunkParts): void {
  if (!isNode(outline)) throw new Error('A map edit needs the map.')
  eachLayer(outline.layers, (l, kind) => {
    const id = String(l.id)
    const { kept, inline } = partsOf(cells[id] === undefined ? l : { ...l, cells: cells[id] }, kind)
    kind.check(kept, Object.fromEntries(Object.entries({ ...inline, ...(parts[id] ?? {}) }).filter(([, part]) => part !== null)))
    return l
  })
}

/**
 * Saves an edit to a map held a chunk at a time, without reading its other chunks: `outline` is the map with its chunked
 * parts taken out (as `readOutline` gives it, with each complete map's cells, without their chunks, in `cells`), and
 * `parts` the chunks the edit changed (null: now empty). Each changed chunk is checked against its layer and written into
 * `dir` (only if it changed), an emptied one goes, a layer the map no longer has loses its folder, and the chunks no edit
 * touched stay as they are. Returns what the map's own file keeps.
 */
export function writeChunkParts(stored: unknown, outline: unknown, cells: Record<string, unknown>, parts: ChunkParts, dir: string): unknown {
  if (!isNode(outline)) throw new Error('A map edit needs the map.')
  const before = new Map<string, { inline: Node; files: string[] }>()
  if (isNode(stored)) {
    eachLayer(stored.layers, (l, kind) => {
      // A layer still keeping a part whole (as layers were kept before that part was kept by chunk) would lose it.
      if (kind.keptWhole?.(l)) throw new Error(`Layer ${String(l.id)} keeps a part whole in the map's own file, as maps were kept before it was kept by chunk. Run the pending map conversions first.`)
      before.set(String(l.id), partsOf(l, kind))
      return l
    })
  }
  const files = new Set<string>()
  const writes: [string, unknown][] = []
  const own = {
    ...outline,
    layers: eachLayer(outline.layers, (l, kind) => {
      const id = String(l.id)
      const { kept, inline: given } = partsOf(cells[id] === undefined ? l : { ...l, cells: cells[id] }, kind)
      const was = before.get(id) ?? { inline: {}, files: [] }
      const folder = chunkFolderName(id)
      const at = (key: string) => path.join(dir, folder, fileName(key))
      const keys = new Set([...was.files, ...Object.keys(was.inline)])
      const changed = Object.entries({ ...given, ...(parts[id] ?? {}) })
      for (const [key] of changed) if (!isChunkKey(key)) throw new Error(`Invalid map chunk ${key} in layer ${id}`)
      const written = Object.fromEntries(changed.filter(([, part]) => part !== null))
      // Every changed chunk must fit its layer before anything is written.
      kind.check(kept, written)
      // A chunk still kept inside the map's own file moves to a file of its own, as any whole save does; one kept in both
      // (part of a chunk still kept in the map's own file) would lose what its file holds, so the map can't be saved so.
      const filed = new Set(was.files)
      for (const key of Object.keys(was.inline)) if (filed.has(key)) throw new Error(`Map chunk ${key} of layer ${id} is kept both in the map's own file and in a file of its own. Run the pending map conversions first.`)
      for (const [key, part] of Object.entries(was.inline)) writes.push([at(key), part])
      for (const [key, part] of changed) {
        if (part === null) keys.delete(key)
        else {
          writes.push([at(key), part])
          keys.add(key)
        }
      }
      for (const key of keys) files.add(folder + '/' + fileName(key))
      return { ...kept, chunkFiles: [...keys].sort() }
    })
  }
  // Written only once every layer's chunks were checked.
  for (const [file, part] of writes) writeIfChanged(file, part)
  prune(dir, files)
  return own
}

/** A stored map's layers kept by chunk: per layer id, the chunks it has, and a complete map's cells without their chunks. */
export type OutlineLayerInfo = Record<string, { chunks: string[]; versions: Record<string, string>; cells?: unknown }>

/**
 * A map read a chunk at a time, wherever it is kept: its outline (cleaned, as `maps.outline` gives it), its layers kept by
 * chunk, and each chunk's part, read when asked for (one at a time).
 */
export interface ChunkedMapRead {
  outline: MapData
  layers: OutlineLayerInfo
  part(layer: string, key: string): unknown
}

/** A map kept in files (its own file's content `stored`, its chunks in `dir`) read a chunk at a time; `id` is the map's. */
export function storedMapRead(stored: unknown, dir: string, id: string): ChunkedMapRead {
  const { map, layers } = readOutline(stored, dir, false)
  return { outline: cleanMap(map, id), layers, part: (layer, key) => readChunkParts(stored, dir, { [layer]: [key] })[layer]?.[key] }
}

/** A map held whole (one made in memory, about to be stored) read as if it were kept by chunk: it is split as saving splits it. */
export function wholeMapRead(map: MapData): ChunkedMapRead {
  const files = new Map<string, unknown>()
  const split = splitChunks(map as unknown as Node, files)
  const { map: outline, layers } = readOutline(split, '', false)
  return { outline: cleanMap(outline, map.id), layers, part: (layer, key) => files.get(chunkFolderName(layer) + '/' + fileName(key)) }
}

/**
 * A map read a chunk at a time, as the edits that write all of it, `batch` chunks each: every edit carries its outline
 * and each complete map's cells, and the next `batch` chunks of its layers, read only as that edit is made. The map is
 * never joined whole, and never more than `batch` chunks of it are held.
 */
export function* mapEdits(read: ChunkedMapRead, batch: number): Generator<MapEdit> {
  const cells: Record<string, unknown> = {}
  const keys: [string, string][] = []
  for (const [id, info] of Object.entries(read.layers)) {
    if (info.cells !== undefined) cells[id] = info.cells
    for (const key of info.chunks) keys.push([id, key])
  }
  const size = Math.max(1, Math.floor(batch))
  for (let at = 0; at === 0 || at < keys.length; at += size) {
    const parts: ChunkParts = {}
    for (const [id, key] of keys.slice(at, at + size)) (parts[id] ??= {})[key] = read.part(id, key)
    yield { map: read.outline, cells, parts }
  }
}

/** A map as a bundle carries it: its outline, each complete map's cells, and the chunks of each layer, each carried as a file of its own (`packedMapFiles`). */
export interface PackedMap {
  map: MapData
  cells: Record<string, unknown>
  chunks: Record<string, string[]>
}

/** The file a packed map's chunk is carried in, under `prefix`. */
const packedFile = (prefix: string, layer: string, key: string) => `${prefix}${chunkFolderName(layer)}/${key.replace(',', '_')}`

/** A map read a chunk at a time, as a bundle carries it (its chunks named in it, read when written: `packedMapFiles`). */
export function packedMapOf(read: ChunkedMapRead): PackedMap {
  const cells: Record<string, unknown> = {}
  const chunks: Record<string, string[]> = {}
  for (const [id, info] of Object.entries(read.layers)) {
    if (info.cells !== undefined) cells[id] = info.cells
    chunks[id] = [...info.chunks]
  }
  return { map: read.outline, cells, chunks }
}

/** A map's chunks as the files a bundle carries beside it, under `prefix`, each read only as it is written. */
export function packedMapFiles(read: ChunkedMapRead, prefix = '', dir: string | null = null): EntryFiles {
  /** Each layer's chunks, made when a file of that layer is first read. */
  const has: Record<string, Set<string>> = {}
  return {
    *names() {
      for (const [id, info] of Object.entries(read.layers)) for (const key of info.chunks) yield packedFile(prefix, id, key)
    },
    read(name) {
      if (!name.startsWith(prefix)) return undefined
      const [folder, file, ...more] = name.slice(prefix.length).split('/')
      const id = Object.keys(read.layers).find((l) => chunkFolderName(l) === folder)
      const key = file?.replace('_', ',')
      if (!id || !key || more.length) return undefined
      const known = (has[id] ??= new Set(read.layers[id].chunks))
      return known.has(key) ? read.part(id, key) : undefined
    },
    bytes() {
      let total = 0
      for (const [id, info] of Object.entries(read.layers)) {
        for (const key of info.chunks) {
          const file = dir ? path.join(dir, chunkFolderName(id), fileName(key)) : null
          total += file && fs.existsSync(file) ? fs.statSync(file).size : JSON.stringify(read.part(id, key) ?? null).length
        }
      }
      return total
    }
  }
}

/**
 * A map a bundle carried (`PackedMap`, checked) read a chunk at a time from the files it came with: each chunk is read
 * from its file only when asked for. Throws, naming it, for a chunk whose file is missing.
 */
export function carriedMapRead(packed: PackedMap, files: CarriedFiles, prefix = ''): ChunkedMapRead {
  const layers: OutlineLayerInfo = {}
  for (const [id, keys] of Object.entries(packed.chunks)) {
    if (!Array.isArray(keys) || !keys.every(isChunkKey)) throw new Error(`Layer ${id} of the carried map ${packed.map.name} lists damaged chunks.`)
    layers[id] = { chunks: [...keys], versions: {}, ...(packed.cells[id] === undefined ? {} : { cells: packed.cells[id] }) }
  }
  for (const [id, cells] of Object.entries(packed.cells)) layers[id] ??= { chunks: [], versions: {}, cells }
  return {
    outline: packed.map,
    layers,
    part: (layer, key) => {
      const part = files(packedFile(prefix, layer, key))
      if (part === undefined) throw new Error(`Chunk ${key} of layer ${layer} of the carried map ${packed.map.name} is missing from the bundle.`)
      return part
    }
  }
}

/** A map packed by chunk (`packedMap`) read as if it were stored so: its outline, its layers' chunks as it gives them, each part from it. */
export function editRead(edit: MapEdit): ChunkedMapRead {
  const layers: OutlineLayerInfo = {}
  eachLayer(edit.map.layers, (l) => {
    const id = String(l.id)
    const chunks = Object.entries(edit.parts[id] ?? {}).filter(([, part]) => part !== null).map(([key]) => key).sort()
    layers[id] = { chunks, versions: {}, ...(edit.cells[id] === undefined ? {} : { cells: edit.cells[id] }) }
    return l
  })
  return { outline: edit.map, layers, part: (layer, key) => edit.parts[layer]?.[key] ?? undefined }
}

/**
 * A map as a bundle or file from before carried it (not yet cleaned), each layer kept as it was before a part of it was
 * kept by chunk (all of a tile layer's tiles in it, row by row) put in its chunked form, the chunks in the layer: what
 * cleaning, and `packedInline`, then read. Any other layer is as it was.
 */
export function inChunkedForm(map: unknown): unknown {
  if (!isNode(map)) return map
  return {
    ...map,
    layers: eachLayer(map.layers, (l, stored) => {
      if (!stored.keptWhole?.(l) || !stored.fromWhole) return l
      const { kept, chunks } = stored.fromWhole(l)
      return stored.join(kept, chunks)
    })
  }
}

/**
 * A map packed by chunk whose outline still keeps parts that are now kept by chunk (one a bundle carried from before
 * they were: a made map whole in its complete map's outline, or a layer `inChunkedForm` put in its chunked form), each such layer's
 * parts put into its chunks with those it gave; `moved` names those layers. Any other layer is as it was.
 */
export function packedInline(edit: MapEdit): { edit: MapEdit; moved: ReadonlySet<string> } {
  const parts: ChunkParts = { ...edit.parts }
  const cells: Record<string, unknown> = { ...edit.cells }
  const moved = new Set<string>()
  const layers = eachLayer(edit.map.layers, (l, stored) => {
    const id = String(l.id)
    const layer = cells[id] === undefined ? l : { ...l, cells: cells[id] }
    if (!Object.keys(stored.split(layer).chunks).length) return l
    const given = Object.fromEntries(Object.entries(parts[id] ?? {}).filter(([, part]) => part !== null))
    const { kept, chunks } = stored.split(stored.join(layer, given))
    const { cells: own, ...outline } = kept
    parts[id] = chunks
    if (own === undefined) delete cells[id]
    else cells[id] = own
    moved.add(id)
    return outline
  })
  if (!moved.size) return { edit, moved }
  return { edit: { map: { ...edit.map, layers: layers as MapData['layers'] }, cells, parts }, moved }
}

/** Whether a layer is one of `ids`, or (with `inside`) inside one. */
type Within = (layer: Node, inside: boolean) => boolean

const within = (ids: ReadonlySet<string>, deep: boolean): Within => (layer, inside) => (deep && inside) || ids.has(String(layer.id))

/** The chunks one stored layer is joined with: `kept` its own part, `keys` its chunks, each read by `part`. */
type PartsFor = (layer: Node, id: string, kept: Node, keys: readonly string[], part: (key: string) => unknown) => Record<string, unknown>

/** A map's outline with the layers `ids` (and, unless `deep` is false, every layer inside them) joined with what `partsFor` gives, then cleaned; every other layer stays its outline. */
function joinedLayers(read: ChunkedMapRead, ids: ReadonlySet<string>, deep: boolean, partsFor: PartsFor): MapData {
  const whole = within(ids, deep)
  const join = (layers: unknown, inside: boolean): unknown =>
    Array.isArray(layers)
      ? layers.map((l) => {
          if (!isNode(l)) return l
          const all = whole(l, inside)
          const own = Array.isArray(l.layers) ? { ...l, layers: join(l.layers, all) } : l
          const stored = findMapLayerType(String(l.kind))?.stored
          const id = String(l.id)
          const info = read.layers[id]
          if (!all || !stored || !info) return own
          const { kept } = stored.split(info.cells === undefined ? own : { ...own, cells: info.cells })
          return stored.join(kept, partsFor(l, id, kept, info.chunks, (key) => read.part(id, key)))
        })
      : layers
  return cleanMap({ ...read.outline, layers: join(read.outline.layers, false) }, read.outline.id)
}

/**
 * A map's outline with only the layers `ids` (and, unless `deep` is false, every layer inside them) read whole, chunks
 * and all. Every other layer stays its outline.
 */
export function withLayersWhole(read: ChunkedMapRead, ids: ReadonlySet<string>, deep = true): MapData {
  return joinedLayers(read, ids, deep, (_layer, _id, _kept, keys, part) => Object.fromEntries(keys.map((key) => [key, part(key)])))
}

/**
 * The top layer `id` of a stored map as `withLayersWhole(read, new Set([id]))` gives it, with every field its chunks fill
 * (each layer type's `streamedJoin`) left to be written a chunk at a time: `JsonWriter` writes it exactly as
 * `JSON.stringify` writes the joined layer, and no layer is joined whole. Each layer is cleaned with its stand-in chunk
 * alone. `most` is how many chunks may be held at once. Null when the map has no such layer.
 */
export function streamedLayer(read: ChunkedMapRead, id: string, most: number): MapLayer | null {
  const joins = new Map<string, { kept: Node; keys: readonly string[]; streamed: StreamedJoin; part: (key: string) => unknown }>()
  const map = joinedLayers(read, new Set([id]), true, (layer, layerId, kept, keys, part) => {
    const streamed = findMapLayerType(String(layer.kind))?.streamedJoin
    if (!streamed) throw new Error(`Layer ${layerId} keeps its parts by chunk but can't be written a chunk at a time.`)
    joins.set(layerId, { kept, keys, streamed, part })
    const standIn = streamed.standIn(kept, keys, part)
    return standIn === null ? {} : { [standIn]: part(standIn) }
  })
  const item = map.layers.find((l) => l.id === id)
  if (!item) return null
  const fill = (layer: unknown): void => {
    if (!isNode(layer)) return
    const join = joins.get(String(layer.id))
    for (const field of join?.streamed.fields ?? []) {
      const parent = field.path.slice(0, -1).reduce<unknown>((at, step) => (isNode(at) ? at[step] : undefined), layer)
      const last = field.path[field.path.length - 1]
      if (isNode(parent) && last in parent) parent[last] = field.streamed(join!.kept, layer, join!.keys, join!.part, most)
    }
    if (Array.isArray(layer.layers)) layer.layers.forEach(fill)
  }
  fill(item)
  return item
}

/** Takes away a map's chunk folder. */
export function removeChunks(dir: string): void {
  forget(dir)
  removePath(dir)
}
