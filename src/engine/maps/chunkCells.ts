import { MapCells } from '@shared/game/cells/MapCells'
import type { MapLayer } from '@shared/maps'
import type { MapEdit, StoredChunks } from '@shared/mapLayers'
import type { CellLookup } from '../worlds/geography'
import { eachLayer, readChunkParts, readOutline, type ChunkedMapRead } from './chunkFiles'

type Node = Record<string, unknown>

/**
 * The ids of the cells in some chunks of one stored layer (`layer`, its own part, with its cells without their chunks).
 * Not cleaned as a whole map: only some of its chunks are here, which may hold no cell at all.
 */
function cellIds(layer: Node, stored: StoredChunks, parts: Record<string, unknown>): Set<string> {
  const { kept } = stored.split(layer)
  const joined = stored.join(kept, parts)
  return MapCells.of({ space: String(joined.id), layers: [{ ...joined, layers: [] } as unknown as MapLayer] }).ids()
}

/** Each of a map's layers kept by chunk that has cells: its outline layer with its cells (without their chunks). */
function cellLayers(read: ChunkedMapRead): { id: string; kind: StoredChunks; layer: Node }[] {
  const out: { id: string; kind: StoredChunks; layer: Node }[] = []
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
