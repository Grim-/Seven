import { MapCells } from '@shared/game/cells/MapCells'
import type { CellChange } from '@shared/game/cellEdits'
import type { MapLayer } from '@shared/maps'
import type { MapEdit, StoredChunks } from '@shared/mapLayers'
import type { CellLookup } from '../worlds/geography'
import { eachLayer, readChunkParts, readOutline, type ChunkedMapRead } from './chunkFiles'

type Node = Record<string, unknown>

/**
 * The cells in some chunks of one stored layer (`layer`, its own part, with its cells without their chunks). Not
 * cleaned as a whole map: only some of its chunks are here, which may hold no cell at all.
 */
function cellsIn(layer: Node, stored: StoredChunks, parts: Record<string, unknown>): MapCells {
  const { kept } = stored.split(layer)
  const joined = stored.join(kept, parts)
  return MapCells.of({ space: String(joined.id), layers: [{ ...joined, layers: [] } as unknown as MapLayer] })
}

const cellIds = (layer: Node, stored: StoredChunks, parts: Record<string, unknown>): Set<string> => cellsIn(layer, stored, parts).ids()

/** A layer kept by chunk that has cells: its outline layer with its cells (without their chunks). */
interface CellLayer {
  id: string
  kind: StoredChunks
  layer: Node
}

/** Each of a map's layers kept by chunk that has cells. */
function cellLayers(read: ChunkedMapRead): CellLayer[] {
  const out: CellLayer[] = []
  eachLayer(read.outline.layers, (l, kind) => {
    const id = String(l.id)
    const cells = read.layers[id]?.cells
    if (cells !== undefined) out.push({ id, kind, layer: { ...l, layers: [], cells } })
    return l
  })
  return out
}

/** Every cell id of a map read a chunk at a time (one chunk held at a time). */
export function readCellIds(read: ChunkedMapRead): Set<string> {
  const ids = new Set<string>()
  for (const { id, kind, layer } of cellLayers(read)) {
    for (const key of read.layers[id].chunks) for (const cell of cellIds(layer, kind, { [key]: read.part(id, key) })) ids.add(cell)
  }
  return ids
}

const NO_CELLS = MapCells.from(null)

/** The cells of one chunk of a map read a chunk at a time; none where it has no such layer or chunk. */
function cellsOf(read: ChunkedMapRead, found: CellLayer | undefined, key: string): MapCells {
  const part = found && read.part(found.id, key)
  return found && part ? cellsIn(found.layer, found.kind, { [key]: part }) : NO_CELLS
}

/**
 * For a complete map (`from`) another takes the place of (`to`, a file imported over it): each cell of the new one and
 * the old one that covered the same tiles, one chunk of each held at a time.
 */
export function takenOver(was: ChunkedMapRead, from: string, now: ChunkedMapRead, to: string): Record<string, string> {
  const before = cellLayers(was).find((l) => l.id === from)
  const after = cellLayers(now).find((l) => l.id === to)
  const old = was.outline.tile
  const tile = now.outline.tile
  const parentOf: Record<string, string> = {}
  for (const key of after ? now.layers[to].chunks : []) {
    const covered = cellsOf(was, before, key)
    if (!covered.any) continue
    for (const cell of cellsOf(now, after, key).all()) {
      const parent = covered.at({ x: (cell.site.x * old.w) / tile.w, y: (cell.site.y * old.h) / tile.h })
      if (parent) parentOf[cell.id] = parent.id
    }
  }
  return parentOf
}

/**
 * What happened to a map's cells between two reads of it, looking only at the chunks that `changed` (by layer), one at
 * a time: the cells that went, those made, and for each made cell the one that covered its spot before, whose place it
 * takes (none on new land).
 */
export function readCellChange(was: ChunkedMapRead, now: ChunkedMapRead, changed: Readonly<Record<string, readonly string[]>>): CellChange {
  const before = new Map(cellLayers(was).map((l) => [l.id, l]))
  const after = new Map(cellLayers(now).map((l) => [l.id, l]))
  const removed: string[] = []
  const made: string[] = []
  const parentOf: Record<string, string> = {}
  for (const [layer, keys] of Object.entries(changed)) {
    for (const key of keys) {
      const old = cellsOf(was, before.get(layer), key)
      const fresh = cellsOf(now, after.get(layer), key)
      for (const cell of old.all()) if (!fresh.find(cell.id)) removed.push(cell.id)
      for (const cell of fresh.all()) {
        if (old.find(cell.id)) continue
        made.push(cell.id)
        const parent = old.at(cell.site)
        if (parent) parentOf[cell.id] = parent.id
      }
    }
  }
  return { removed, made, keepsOwners: true, parentOf }
}

/** What `edit` does to the cells of the map `was` (as stored before it is saved), as `readCellChange` tells it. */
export function editCellChange(was: ChunkedMapRead, edit: MapEdit): CellChange {
  const layers = Object.fromEntries(Object.entries(edit.cells).map(([id, cells]) => [id, { chunks: [], versions: {}, cells }]))
  const now: ChunkedMapRead = { outline: edit.map, layers, part: (layer, key) => edit.parts[layer]?.[key] ?? undefined }
  const staying = new Set<string>()
  eachLayer(edit.map.layers, (l) => {
    staying.add(String(l.id))
    return l
  })
  const changed: Record<string, string[]> = {}
  for (const [id, parts] of Object.entries(edit.parts)) changed[id] = Object.keys(parts)
  // A layer the edit drops loses every chunk it has.
  for (const [id, info] of Object.entries(was.layers)) if (!staying.has(id)) changed[id] = [...info.chunks]
  return readCellChange(was, now, changed)
}

/** A complete map layer of a map read a chunk at a time, with all its cells put in (its other chunked parts too); null when it has no cells. */
export function readCellLayer(read: ChunkedMapRead, layerId: string): MapLayer | null {
  const found = cellLayers(read).find((l) => l.id === layerId)
  if (!found) return null
  const parts = Object.fromEntries(read.layers[layerId].chunks.map((key) => [key, read.part(layerId, key)]))
  const { kept } = found.kind.split(found.layer)
  return found.kind.join(kept, parts) as unknown as MapLayer
}

/**
 * Which cells a map kept by chunk has, as `edit` leaves it (with no edit, as stored), reading no more of it than it must:
 * the chunks the edit changed are read as they were, and the map's other chunks only when asked about a cell that isn't
 * in a changed chunk nor in `known` (cells already given a region, so found before), one chunk at a time until found.
 */
export function chunkedCells(stored: unknown, dir: string, known: Record<string, unknown>, edit?: MapEdit): CellLookup {
  const added = new Set<string>()
  const removed = new Set<string>()
  const changedKeys = new Map<string, Set<string>>()
  if (edit) {
    eachLayer(edit.map.layers, (l, kind) => {
      const id = String(l.id)
      const changed = edit.parts[id]
      if (!changed || !Object.keys(changed).length) return l
      changedKeys.set(id, new Set(Object.keys(changed)))
      const own = edit.cells[id] === undefined ? l : { ...l, cells: edit.cells[id] }
      const was = readChunkParts(stored, dir, { [id]: Object.keys(changed) })[id] ?? {}
      const now = Object.fromEntries(Object.entries(changed).filter(([, part]) => part !== null))
      const before = cellIds(own, kind, was)
      const after = cellIds(own, kind, now)
      for (const cell of before) if (!after.has(cell)) removed.add(cell)
      for (const cell of after) added.add(cell)
      return l
    })
  }
  // The stored chunks not read yet, per layer, each read (alone) the first time a cell is looked for past those read.
  const found = new Set<string>()
  let unread: { id: string; kind: StoredChunks; layer: Node; keys: string[] }[] | null = null
  const lookFor = (cell: string): boolean => {
    if (found.has(cell)) return true
    if (!unread) {
      const { layers } = readOutline(stored, dir, false)
      const list: { id: string; kind: StoredChunks; layer: Node; keys: string[] }[] = []
      eachLayer((stored as Node).layers, (l, kind) => {
        const id = String(l.id)
        const info = layers[id]
        if (info?.cells === undefined) return l
        const { chunkFiles: _files, ...rest } = l
        list.push({ id, kind, layer: { ...rest, cells: info.cells }, keys: info.chunks.filter((key) => !changedKeys.get(id)?.has(key)) })
        return l
      })
      unread = list
    }
    for (const layer of unread) {
      while (layer.keys.length) {
        const key = layer.keys.shift()!
        const part = readChunkParts(stored, dir, { [layer.id]: [key] })[layer.id] ?? {}
        for (const id of cellIds(layer.layer, layer.kind, part)) found.add(id)
        if (found.has(cell)) return true
      }
    }
    return false
  }
  return {
    has: (cell) => added.has(cell) || (!removed.has(cell) && (Object.hasOwn(known, cell) || lookFor(cell)))
  }
}

/**
 * Which cells a map read a chunk at a time has (one being carried in, say), reading no more of it than it must: `known`
 * cells first, then its chunks one at a time, only when asked about a cell not found yet.
 */
export function readCells(read: ChunkedMapRead, known: Record<string, unknown>): CellLookup {
  const found = new Set<string>()
  const unread = cellLayers(read).map((l) => ({ ...l, keys: [...read.layers[l.id].chunks] }))
  const lookFor = (cell: string): boolean => {
    if (found.has(cell)) return true
    for (const layer of unread) {
      while (layer.keys.length) {
        const key = layer.keys.shift()!
        for (const id of cellIds(layer.layer, layer.kind, { [key]: read.part(layer.id, key) })) found.add(id)
        if (found.has(cell)) return true
      }
    }
    return false
  }
  return { has: (cell) => Object.hasOwn(known, cell) || lookFor(cell) }
}
