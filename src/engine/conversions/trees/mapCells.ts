import { SUBDIVISION_VERSION, type MapCell, type MapSubdivision } from '@shared/game/geography'
import { chunkSizeOf, withCells } from '@shared/game/cells/chunks'
import { cutAtChunkLines } from '@shared/game/cells/cutAtChunks'
import { findMapLayerType } from '@shared/mapLayers'
import { areaFrom0 } from '@shared/mapLayers/area'
import { completeMapHolding } from '@shared/mapLayers/completeMap'
import type { MapLayer } from '@shared/maps'
import { isNode, type Converted, type Node } from './pieceLists'

/** The cells a map kept before chunks: one list for the whole map. */
interface OldSubdivision {
  version: 1
  parameters: { spacing: number; width: number; height: number }
  cells: MapCell[]
}

const isOld = (v: unknown): v is OldSubdivision => isNode(v) && v.version === 1 && Array.isArray(v.cells) && isNode(v.parameters)

/** The cells a map kept by chunk before they were kept compactly: each cell with its own corners. */
interface ChunkedSubdivision {
  version: 2
  parameters: MapSubdivision['parameters']
  chunks: Record<string, MapCell[]>
}

const isChunked = (v: unknown): v is ChunkedSubdivision => isNode(v) && v.version === 2 && isNode(v.chunks) && isNode(v.parameters)

/** Cells kept in an older form than today's. */
const isBehind = (cells: unknown) => isOld(cells) || isChunked(cells)

/** Cells in any form a map kept, in today's form; `pieces` says which cells an old cell was cut into. */
function current(cells: unknown, tile: Node): { grid: MapSubdivision; pieces: Map<string, string[]> } {
  if (isOld(cells)) return chunked(cells, tile)
  if (isChunked(cells)) return { grid: withCells({ version: SUBDIVISION_VERSION, parameters: cells.parameters, chunks: {} }, Object.values(cells.chunks).flat()), pieces: new Map() }
  return { grid: cells as MapSubdivision, pieces: new Map() }
}

/**
 * Old cells kept by chunk: every cell crossing a chunk line is cut along it, its largest piece keeping its id. `pieces`
 * says which cells each old cell became, so whatever was on it goes onto every piece.
 */
function chunked(old: OldSubdivision, tile: Node): { grid: MapSubdivision; pieces: Map<string, string[]> } {
  const tileSize = { w: Number(tile.w) || 1, h: Number(tile.h) || 1 }
  const parameters = { ...old.parameters, ...chunkSizeOf({ tile: tileSize }) }
  const pieces = new Map<string, string[]>()
  const cells = old.cells.flatMap((cell) => {
    const cut = cutAtChunkLines(cell, parameters)
    if (cut.length > 1) pieces.set(cell.id, cut.map((c) => c.id))
    return cut
  })
  return { grid: withCells({ version: SUBDIVISION_VERSION, parameters, chunks: {} }, cells), pieces }
}

/** Owners (a world's regions) of the old cells, onto every piece each became. */
function ownersOnPieces(owners: unknown, pieces: Map<string, string[]>): unknown {
  if (!isNode(owners) || !pieces.size) return owners
  const next: Node = { ...owners }
  for (const [id, made] of pieces) if (typeof owners[id] === 'string') for (const piece of made) next[piece] = owners[id]
  return next
}

/** A stored map: a map document or a world's copy of one. */
const isMap = (v: unknown): v is Node => isNode(v) && typeof v.id === 'string' && Array.isArray(v.layers) && isNode(v.tile) && isNode(v.size)

/** The stored complete maps (map layers) among layers, those inside them included. */
function completeMapsIn(layers: unknown): Node[] {
  if (!Array.isArray(layers)) return []
  return layers.filter(isNode).flatMap((l) => [...(findMapLayerType(String(l.kind))?.collision ? [l] : []), ...completeMapsIn(l.layers)])
}

/** A map still to move: it keeps cells of its own, has no complete map to hold them, or one keeps cells in an older form. */
const needsMoving = (map: Node) => map.subdivision !== undefined || !completeMapsIn(map.layers).length || completeMapsIn(map.layers).some((l) => isBehind(l.cells))

/** Everything a map without a complete map holds, inside one, the map's size. */
function wrapped(map: Node): Node {
  const tile = map.tile as Node
  const size = map.size as Node
  const columns = Math.max(1, Math.ceil((Number(size.w) || 1) / (Number(tile.w) || 1)))
  const rows = Math.max(1, Math.ceil((Number(size.h) || 1) / (Number(tile.h) || 1)))
  return { ...map, layers: [completeMapHolding(typeof map.name === 'string' && map.name ? map.name : 'Map', areaFrom0(columns, rows), map.layers as MapLayer[])] }
}

function withLayer(layers: unknown[], id: unknown, change: (l: Node) => Node): unknown[] {
  return layers.map((l) => (!isNode(l) ? l : l.id === id ? change(l) : Array.isArray(l.layers) ? { ...l, layers: withLayer(l.layers, id, change) } : l))
}

/**
 * One map's cells moved onto its complete map. A map with none first gets one holding everything it had. Cells are
 * placed only on a map with one complete map, at the map's top-left, with no cells of its own yet; any other map
 * keeps them where they were and is listed in `unplaced`.
 */
function moved(map: Node): { map: Node; changed: boolean; pieces: Map<string, string[]>; unplaced: boolean } {
  let next = map
  let changed = false
  if (!completeMapsIn(next.layers).length) {
    next = wrapped(next)
    changed = true
  }
  const pieces = new Map<string, string[]>()
  for (const layer of completeMapsIn(next.layers).filter((l) => isBehind(l.cells))) {
    const made = current(layer.cells, next.tile as Node)
    for (const [id, cut] of made.pieces) pieces.set(id, cut)
    next = { ...next, layers: withLayer(next.layers as unknown[], layer.id, (l) => ({ ...l, cells: made.grid })) }
    changed = true
  }
  if (next.subdivision === undefined) return { map: next, changed, pieces, unplaced: false }
  const all = completeMapsIn(next.layers)
  const target = all.length === 1 ? all[0] : null
  const at = target && isNode(target.offset) ? target.offset : {}
  if (!target || Number(at.x) || Number(at.y) || target.cells !== undefined) return { map: next, changed, pieces, unplaced: true }
  const made = current(next.subdivision, next.tile as Node)
  for (const [id, cut] of made.pieces) pieces.set(id, cut)
  const { subdivision: _gone, ...rest } = next
  return { map: { ...rest, layers: withLayer(next.layers as unknown[], target.id, (l) => ({ ...l, cells: made.grid })) }, changed: true, pieces, unplaced: false }
}

export interface CellsMoved extends Converted {
  /** Maps whose cells can't be placed on one complete map, by id. */
  unplaced: string[]
}

/**
 * Every map in a stored value with its cells on its complete map (kept by chunk; a map with no complete map gets
 * one holding all it had); a world's map use carries its regions onto cells cut along chunk lines.
 */
export function convertMapCells(value: unknown): CellsMoved {
  if (Array.isArray(value)) {
    let count = 0
    const unplaced: string[] = []
    const out = value.map((v) => {
      const r = convertMapCells(v)
      count += r.count
      unplaced.push(...r.unplaced)
      return r.value
    })
    return { value: out, count, unplaced }
  }
  if (!isNode(value)) return { value, count: 0, unplaced: [] }
  let count = 0
  const unplaced: string[] = []
  let node: Node = value
  const take = (map: Node): Node => {
    if (!needsMoving(map)) return map
    const r = moved(map)
    if (r.changed) count++
    if (r.unplaced) unplaced.push(String(map.id))
    if (r.pieces.size) {
      node = { ...node, cellRegions: ownersOnPieces(node.cellRegions, r.pieces) }
      if (node.cellRegions === undefined) delete node.cellRegions
    }
    return r.map
  }
  const hasCopy = isMap(node.instance)
  if (hasCopy) {
    const instance = take(node.instance as Node)
    node = { ...node, instance }
  }
  const isOwnMap = isMap(node)
  if (isOwnMap) node = take(node)
  const out: Node = {}
  for (const [key, child] of Object.entries(node)) {
    if ((key === 'instance' && hasCopy) || (key === 'layers' && isOwnMap)) {
      out[key] = child
      continue
    }
    const r = convertMapCells(child)
    out[key] = r.value
    count += r.count
    unplaced.push(...r.unplaced)
  }
  return { value: out, count, unplaced }
}
