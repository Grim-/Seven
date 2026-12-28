import { COLLISION_CHUNK, isChunkKey } from './chunk'
import type { TileArea } from './collision'
import type { StoredChunks } from './registry'
import { checkTileChunk, chunkedTiles } from './tileGrid'
import { readSubdivision } from '../game/geography'
import { checkMadeChunks, joinMade, madeGrids, madeLayout, splitMade, withMadeGrids, type StoredMap } from '../mapGen/storedMap'
import { wholeCut } from './chunkCut'
import { gridChunks } from './chunkGrid'
import { numberGrid } from './numberGrid'

type Node = Record<string, unknown>

const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.round(n)) : 1)

/** Whether two stored values are the same: the same object, or written out alike. */
export const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

const chunksOf = (part: unknown): Node => (isNode(part) && isNode(part.chunks) ? part.chunks : {})

const collisionTypes = (layer: Node) => (isNode(layer.collision) ? layer.collision.types : undefined)

/** The name of a tile layer's one grid (`StoredChunks.grids`). */
export const TILES_GRID = 'tiles'

/** The name of a complete map's painted collision grid (`StoredChunks.grids`). */
export const COLLISION_GRID = 'collision'

/** A tile layer's tiles (`chunks`) kept one chunk at a time: each a whole chunk's tiles, row by row; chunks with no tiles are not kept. */
export const tileGridChunks: StoredChunks = {
  split(layer) {
    const { chunks, ...kept } = layer
    return { kept, chunks: isNode(chunks) ? { ...chunks } : {} }
  },
  join(layer, chunks, gone = []) {
    const tiles: Record<string, unknown> = isNode(layer.chunks) ? { ...layer.chunks } : {}
    for (const key of gone) delete tiles[key]
    for (const [key, part] of Object.entries(chunks)) {
      checkTileChunk(key, part)
      if (part.some((t) => t !== 0)) tiles[key] = part
      else delete tiles[key]
    }
    return { ...layer, chunks: tiles }
  },
  check(_kept, chunks) {
    for (const [key, part] of Object.entries(chunks)) checkTileChunk(key, part)
  },
  sameChunking: () => true,
  grids: (layer, holds) => ({ [TILES_GRID]: numberGrid(wholeCut(), chunksOf(layer) as Record<string, readonly number[]>, holds) }),
  withGrids(layer, grids) {
    let out = layer
    for (const [name, grid] of Object.entries(grids)) {
      if (name !== TILES_GRID) throw new Error(`A tile layer has no grid ${name}`)
      out = tileGridChunks.join({ ...out, chunks: {} }, gridChunks(grid))
    }
    return out
  },
  // Before tiles were kept by chunk, a tile layer kept them all in `tiles`, row by row.
  keptWhole: (layer) => Array.isArray(layer.tiles),
  fromWhole(layer) {
    const { tiles, chunks: _none, columns, rows, ...kept } = layer
    return { kept, chunks: { ...chunkedTiles(whole(columns), whole(rows), Array.isArray(tiles) ? tiles : []) } }
  }
}

/** Refuses painted collision that is not a whole chunk's: read as one, its paint would lie on the wrong tiles. */
function checkWholePaint(key: string, paint: unknown): asserts paint is readonly unknown[] {
  const tiles = COLLISION_CHUNK * COLLISION_CHUNK
  if (!Array.isArray(paint) || paint.length !== tiles) throw new Error(`Collision chunk ${key} is not a whole chunk of ${tiles} tiles`)
}

const withoutChunks = (part: Node): Node => {
  const { chunks: _taken, ...rest } = part
  return rest
}

/** A complete map's made map split for keeping by chunk; null when it has none. */
const madeSplit = (layer: Node) => (isNode(layer.made) ? splitMade(layer.made as unknown as StoredMap) : null)

/** Cells are laid out by their parameters, painted collision names its types by number, and a made map's grids by its outline. */
const sameCompleteMapChunking = (was: Node, now: Node) =>
  sameValue(was.cells, now.cells) && sameValue(collisionTypes(was), collisionTypes(now)) && madeLayout(was.made) === madeLayout(now.made)

/** What a complete map keeps in each of its chunks: its cells, its painted collision and what its generator made there. */
export type CompleteMapPart = 'cells' | 'collision' | 'made'

/**
 * A complete map's chunk part (as `completeMapChunks` splits it) with one of what it keeps there set to `value`
 * (undefined or null: none there); null when the chunk is left with nothing.
 */
export function withCompletePart(part: unknown, field: CompleteMapPart, value: unknown): Record<string, unknown> | null {
  const { [field]: _old, ...rest } = isNode(part) ? part : {}
  const next = value === undefined || value === null ? rest : { ...rest, [field]: value }
  return Object.keys(next).length ? next : null
}

/** A complete map's own chunked parts: its cells, its painted collision and what its generator made, all kept by chunk. */
export const completeMapChunks: StoredChunks = {
  split(layer) {
    const cells = chunksOf(layer.cells)
    const collision = chunksOf(layer.collision)
    const made = madeSplit(layer)
    const madeChunks: Node = made?.chunks ?? {}
    const chunks: Node = {}
    for (const key of new Set([...Object.keys(cells), ...Object.keys(collision), ...Object.keys(madeChunks)])) {
      chunks[key] = {
        ...(cells[key] === undefined ? {} : { cells: cells[key] }),
        ...(collision[key] === undefined ? {} : { collision: collision[key] }),
        ...(madeChunks[key] === undefined ? {} : { made: madeChunks[key] })
      }
    }
    const kept = {
      ...layer,
      ...(isNode(layer.cells) ? { cells: withoutChunks(layer.cells) } : {}),
      ...(isNode(layer.collision) ? { collision: withoutChunks(layer.collision) } : {}),
      ...(made ? { made: made.outline } : {})
    }
    return { kept, chunks }
  },
  join(layer, chunks, gone = []) {
    const cells: Node = { ...chunksOf(layer.cells) }
    const collision: Node = { ...chunksOf(layer.collision) }
    const was = madeSplit(layer)
    const made: Record<string, Record<string, unknown>> = { ...(was?.chunks ?? {}) }
    for (const key of gone) {
      delete cells[key]
      delete collision[key]
      delete made[key]
    }
    for (const [key, part] of Object.entries(chunks)) {
      if (!isNode(part)) throw new Error(`Invalid map chunk ${key}`)
      if (part.cells !== undefined) cells[key] = part.cells
      if (part.collision !== undefined) {
        checkWholePaint(key, part.collision)
        collision[key] = part.collision
      }
      if (isNode(part.made)) made[key] = part.made
    }
    return {
      ...layer,
      ...(isNode(layer.cells) ? { cells: { ...layer.cells, chunks: cells } } : {}),
      collision: { ...(isNode(layer.collision) ? layer.collision : { types: [] }), chunks: collision },
      ...(was ? { made: joinMade(was.outline, made, layer.made as unknown as StoredMap) } : {})
    }
  },
  check(kept, chunks) {
    const types = isNode(kept.collision) && Array.isArray(kept.collision.types) ? kept.collision.types.length : 0
    const cells: Node = {}
    const made: Node = {}
    for (const [key, part] of Object.entries(chunks)) {
      if (!isNode(part) || !isChunkKey(key)) throw new Error(`Invalid map chunk ${key}`)
      const paint = part.collision
      if (paint !== undefined) {
        checkWholePaint(key, paint)
        if (!paint.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= types)) throw new Error(`Collision chunk ${key} does not fit its map`)
      }
      if (part.cells !== undefined) cells[key] = part.cells
      if (part.made !== undefined) made[key] = part.made
    }
    if (isNode(kept.cells)) readSubdivision({ ...kept.cells, chunks: cells }, false)
    else if (Object.keys(cells).length) throw new Error('Cell chunks were given to a map with no cells.')
    if (Object.keys(made).length) checkMadeChunks(kept.made, made)
  },
  sameChunking: (was, now) => sameCompleteMapChunking(was, now),
  grids: (layer, holds) => ({
    [COLLISION_GRID]: numberGrid(wholeCut(layer.area as TileArea), chunksOf(layer.collision) as Record<string, readonly number[]>, holds),
    ...madeGrids(isNode(layer.made) ? (layer.made as unknown as StoredMap) : undefined)
  }),
  withGrids(layer, grids) {
    const { [COLLISION_GRID]: paint, ...made } = grids
    let out = layer
    if (paint) {
      const chunks = gridChunks(paint)
      // Only the chunks the grid changed are checked: the rest are the layer's own, checked when they were saved.
      const was = chunksOf(layer.collision)
      completeMapChunks.check(layer, Object.fromEntries(Object.entries(chunks).filter(([key, part]) => part !== was[key]).map(([key, part]) => [key, { collision: part }])))
      out = { ...out, collision: { ...(isNode(layer.collision) ? layer.collision : { types: [] }), chunks } }
    }
    if (Object.keys(made).length) {
      const was = isNode(layer.made) ? (layer.made as unknown as StoredMap) : null
      if (!was) throw new Error('This map has no made map to put grids into')
      const next = withMadeGrids(was, made)
      if (next !== was) out = { ...out, made: next }
    }
    return out
  }
}
