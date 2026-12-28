import { changeLayer, childLayers, withChildren, type MapData, type MapLayer, type MapLayerData, type MapSpace, type TileLayerData } from '../maps'
import { boundsHold, boundsShared, type Bounds, type Point } from '../shapes'
import { areaAround, areaBounds, areaHolds, areaShared, areaUnder, checkArea } from './area'
import { chunkIn, chunkInside, chunkPart, COLLISION_CHUNK } from './chunk'
import type { TileArea } from './collision'
import { completeMapOf } from './completeMap'
import { thingBoxes, type ThingBox } from './grownToHold'
import { mapLayerType } from './registry'
import { keptIn } from './tilesKept'

/** A named spot on a map: a door, or someone standing there. */
export interface MapMark {
  name: string
  at: Point
}

/** What cutting a map layer back to `area` would do, for showing before it is done. */
export interface TrimPlan {
  area: TileArea
  /** How many painted tiles go. */
  tiles: number
  /** The cells that go. */
  cells: string[]
  /** What stands wholly past the new edge: it is kept, off the map. */
  outside: ThingBox[]
  /** What has to stay on the map and would not: while there is any, the map isn't trimmed. */
  blocked: MapMark[]
}

type Chunks = Readonly<Record<string, readonly number[]>>

/** The tile layers read in a map layer, not those of a map layer in it (a space of its own). */
function ownTileLayers(layers: readonly MapLayer[]): TileLayerData[] {
  return layers.flatMap((layer) => {
    if (layer.kind === 'tiles') return [layer]
    return mapLayerType(layer).collision ? [] : ownTileLayers(childLayers(layer) ?? [])
  })
}

const chunksOf = (layer: MapLayerData): Chunks[] => [...ownTileLayers(layer.layers).map((l) => l.chunks), layer.collision.chunks]

/** What stands in a space: what is in its map layer, and its lists, which a space keeps beside it. */
function standingIn(map: MapSpace): ThingBox[] {
  const { shapes, triggers, spawners, spawnPoints } = map
  return [...thingBoxes(map, { ...completeMapOf(map, map.space), shapes, triggers, spawners, spawnPoints }).values()]
}

/** Calls `visit` with each tile of a chunk that isn't 0. */
function eachIn(key: string, part: readonly number[], visit: (column: number, row: number) => void): void {
  const chunk = chunkIn(key)
  if (!chunk) return
  part.forEach((n, i) => {
    if (n) visit(chunk.column + (i % COLLISION_CHUNK), chunk.row + Math.floor(i / COLLISION_CHUNK))
  })
}

/**
 * The smallest area holding everything on a space, as loaded: its tiles, painted collision, what stands in it and
 * `marks`; null when there is nothing.
 */
export function contentArea(map: MapSpace, marks: readonly MapMark[]): TileArea | null {
  const own = completeMapOf(map, map.space)
  let found: TileArea | null = null
  const add = (area: TileArea) => {
    found = found ? areaAround(found, area) : area
  }
  for (const { box } of standingIn(map)) add(areaUnder(box, map.tile))
  for (const { at } of marks) add(areaUnder({ ...at, w: 0, h: 0 }, map.tile))
  for (const chunks of chunksOf(own)) {
    for (const [key, part] of Object.entries(chunks)) {
      // A chunk wholly inside what is found already adds nothing.
      if (found && chunkInside(found, key)) continue
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
      eachIn(key, part, (column, row) => {
        left = Math.min(left, column)
        top = Math.min(top, row)
        right = Math.max(right, column)
        bottom = Math.max(bottom, row)
      })
      if (right >= left) add({ column: left, row: top, columns: right - left + 1, rows: bottom - top + 1 })
    }
  }
  return found
}

/** Whether any of a box (a point's has no size) lies in an area's pixels. */
const reaches = (area: Bounds, box: Bounds): boolean => boundsHold(area, box) || boundsShared(area, box) !== null

/**
 * What cutting a space back to `area` would do. `fixed` has to stay on the map (doors, parties); `standing` is listed
 * with what would be past the edge. What was off the map before counts as neither. Whatever the trim cuts must be loaded
 * (`HeldMap.trimReach`).
 */
export function trimPlan(map: MapSpace, area: TileArea, fixed: readonly MapMark[], standing: readonly MapMark[]): TrimPlan {
  const own = completeMapOf(map, map.space)
  checkArea(area, own.name)
  const before = areaBounds(own.area, map.tile)
  const after = areaBounds(area, map.tile)
  const lost = (box: Bounds) => reaches(before, box) && !reaches(after, box)
  const spot = ({ at }: MapMark): Bounds => ({ ...at, w: 0, h: 0 })
  let tiles = 0
  for (const { chunks } of ownTileLayers(own.layers)) {
    for (const [key, part] of Object.entries(chunks)) {
      if (chunkInside(area, key)) continue
      eachIn(key, part, (column, row) => {
        if (!areaHolds(area, column, row)) tiles++
      })
    }
  }
  return {
    area,
    tiles,
    cells: cellsPast(own, area),
    outside: [...standingIn(map), ...standing.map((mark) => ({ name: mark.name, box: spot(mark) }))].filter(({ box }) => lost(box)),
    blocked: fixed.filter((mark) => lost(spot(mark)))
  }
}

/** The cells that go when a map layer is cut back to `area`: those of the chunks wholly past it. */
export function cellsPast(layer: MapLayerData, area: TileArea): string[] {
  return Object.entries(layer.cells?.chunks ?? {}).flatMap(([key, chunk]) => (chunkPart(area, key) ? [] : chunk.cells.map((cell) => cell.id)))
}

/** The map with one map layer cut back to `area`: the tiles, painted collision and cells past it go; everything standing in it stays as it is. */
export function trimmedTo(map: MapData, layerId: string, area: TileArea): MapData {
  const own = completeMapOf(map, layerId)
  const kept = areaShared(own.area, area)
  if (!kept) throw new Error(`Nothing of ${own.name} would be left.`)
  return { ...map, layers: changeLayer(map.layers, layerId, () => ({ ...mapLayerType(own).trimmed(own, keptIn(kept)), area: kept }) as MapLayer) }
}

/** `now` with the chunks a trim changed (from `before` to `after`) as they were. */
function chunksBack<P>(now: Readonly<Record<string, P>>, before: Readonly<Record<string, P>>, after: Readonly<Record<string, P>>): Record<string, P> {
  const cut = Object.entries(before).filter(([key, part]) => after[key] !== part)
  return { ...now, ...Object.fromEntries(cut) }
}

/**
 * Takes a trim back: `map` with what cutting its map layer from `before` to `after` took put back, and its area holding
 * all it held then. Whatever else changed since stays.
 */
export function untrimmed(map: MapData, before: MapLayerData, after: MapLayerData): MapData {
  const was = new Map(ownTileLayers(before.layers).map((l) => [l.id, l.chunks]))
  const cut = new Map(ownTileLayers(after.layers).map((l) => [l.id, l.chunks]))
  const back = (layers: readonly MapLayer[]): MapLayer[] =>
    layers.map((layer): MapLayer => {
      if (layer.kind === 'tiles') return { ...layer, chunks: chunksBack(layer.chunks, was.get(layer.id) ?? {}, cut.get(layer.id) ?? {}) }
      const kids = mapLayerType(layer).collision ? null : childLayers(layer)
      return kids ? withChildren(layer, back(kids)) : layer
    })
  const own = completeMapOf(map, before.id)
  const left = new Set(after.landmarks?.map((l) => l.id))
  const restored: MapLayerData = {
    ...own,
    area: areaAround(own.area, before.area),
    layers: back(own.layers),
    collision: { ...own.collision, chunks: chunksBack(own.collision.chunks, before.collision.chunks, after.collision.chunks) },
    ...(own.cells && before.cells ? { cells: { ...own.cells, chunks: chunksBack(own.cells.chunks, before.cells.chunks, after.cells?.chunks ?? {}) } } : {}),
    ...(before.landmarks ? { landmarks: [...(own.landmarks ?? []), ...before.landmarks.filter((l) => !left.has(l.id))] } : {})
  }
  return { ...map, layers: changeLayer(map.layers, before.id, () => restored) }
}
