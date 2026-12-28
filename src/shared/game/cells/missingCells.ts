import type { MapSpace } from '../../maps'
import { completeMapOf } from '../../mapLayers/completeMap'
import { filledCells, regenerateCells } from '../cellEdits'
import { shareCorners } from '../cellRings'
import type { MapCell, MapSubdivision } from '../geography'
import { groundChunks, mapTerrain, terrainLayers, type MapTerrain, type TerrainSource } from '../mapTerrain'
import { chunkCells, generateSubdivision, sizesOfCells } from '../subdivision'
import { chunkCells as cellsIn } from './cellChunk'
import type { CellArea } from './CellGrid'
import { CellRoom } from './CellRoom'
import { chunkArea, chunkSizeOf } from './chunks'
import { onCompleteMap, type MapCellEdit } from './mapCellEdits'

/** A chunk with ground no cell follows: all of it, or the `room` its cells of no terrain (`empty`) take up. */
interface Gap {
  key: string
  area: CellArea
  part: { empty: readonly MapCell[]; room: CellRoom } | null
}

const ringsOf = (cell: MapCell) => [cell.outline, ...cell.holes]

/** The chunks of a space with ground and no cells for it. */
function gapsIn(map: MapSpace, cells: MapSubdivision, terrain: MapTerrain | null): Gap[] {
  const kept = new Map(terrainLayers(map).map((l) => [l.id, Object.keys(l.chunks)]))
  return groundChunks(map, (id) => kept.get(id) ?? []).flatMap((key): Gap[] => {
    const area = chunkArea(cells.parameters, key)
    const own = cellsIn(cells, key)
    if (!own.length) return [{ key, area, part: null }]
    const empty = own.filter((cell) => cell.domain === '')
    if (!empty.length || !terrain?.grid.chunk(key)) return []
    const room = new CellRoom(empty.flatMap(ringsOf), area, { w: terrain.tileW, h: terrain.tileH })
    const left = Math.round(area.x / terrain.tileW)
    const top = Math.round(area.y / terrain.tileH)
    for (const [x, y] of room.tiles()) if (terrain.groups[terrain.grid.at(left + x, top + y)] !== '') return [{ key, area, part: { empty, room } }]
    return []
  })
}

/** Where (in a space's pixels, a chunk each) it has ground without cells, among the chunks it holds. */
export function missingCellAreas(map: MapSpace, source: TerrainSource): CellArea[] {
  const { cells } = completeMapOf(map, map.space)
  if (cells) return gapsIn(map, cells, mapTerrain(map, source)).map((gap) => gap.area)
  const kept = new Map(terrainLayers(map).map((l) => [l.id, Object.keys(l.chunks)]))
  return groundChunks(map, (id) => kept.get(id) ?? []).map((key) => chunkArea(chunkSizeOf(map), key))
}

/** New cells and the kept ones beside them, with every corner either has on the border they share. */
function cornered(kept: readonly MapCell[], made: readonly MapCell[]): { kept: MapCell[]; made: MapCell[] } {
  const all = [...kept, ...made]
  const rings = shareCorners(all.flatMap(ringsOf))
  let at = 0
  const next = all.map((cell) => {
    const [outline, ...holes] = rings.slice(at, (at += 1 + cell.holes.length))
    return { ...cell, outline, holes }
  })
  const more = (cell: MapCell, i: number) => ringsOf(cell).some((ring, r) => ring.length !== ringsOf(all[i])[r].length)
  return { kept: next.slice(0, kept.length).filter(more), made: next.slice(kept.length) }
}

/**
 * Makes cells only for the ground of a space that has none: whole chunks with no cells, and in chunks that have some
 * only the cells of no terrain that ground now lies under. Every other cell keeps its id, its shape and whatever is on
 * it, and the new ones are the size those were made at. A space with no cells gets all of its own. Null when no ground
 * is without cells. The map (held whole) is untouched until the edit is applied.
 */
export function makeMissingCells(map: MapSpace, source: TerrainSource): MapCellEdit | null {
  const { cells } = completeMapOf(map, map.space)
  if (!cells) {
    const fresh = generateSubdivision(map, source)
    return Object.keys(fresh.chunks).length ? onCompleteMap(map.space, regenerateCells({ ...fresh, chunks: {} }, fresh)) : null
  }
  const now = chunkSizeOf(map)
  if (cells.parameters.chunkWidth !== now.chunkWidth || cells.parameters.chunkHeight !== now.chunkHeight) {
    throw new Error("The map's tile size changed since its cells were made: regenerate the whole map.")
  }
  const terrain = mapTerrain(map, source)
  const sizes = sizesOfCells(cells)
  const removed: string[] = []
  const made: MapCell[] = []
  const changed: MapCell[] = []
  for (const { key, area, part } of gapsIn(map, cells, terrain)) {
    if (!part) {
      made.push(...chunkCells(area, terrain, sizes))
      continue
    }
    const gone = new Set(part.empty.map((cell) => cell.id))
    const both = cornered(cellsIn(cells, key).filter((cell) => !gone.has(cell.id)), chunkCells(area, terrain, sizes, part.room))
    removed.push(...gone)
    made.push(...both.made)
    changed.push(...both.kept)
  }
  return made.length ? onCompleteMap(map.space, filledCells(cells, removed, made, changed)) : null
}
