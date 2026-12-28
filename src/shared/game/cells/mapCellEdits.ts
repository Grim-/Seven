import type { MapData, MapSpace } from '../../maps'
import { completeMapOf, withMapCells } from '../../mapLayers/completeMap'
import type { Point } from '../../shapes'
import { mergeCells, moveBorderPoint, splitCell, type CellChange, type CellEdit } from '../cellEdits'
import type { MapSubdivision } from '../geography'
import { MapCells } from './MapCells'

/**
 * A cell edit on a map: each complete map (map layer) whose cells it changes, with its cells afterwards, and which
 * cells it removed, made and reshaped. Every other cell is untouched.
 */
export interface MapCellEdit extends CellChange {
  cells: Record<string, MapSubdivision>
  changed: string[]
}

/** A cell edit on one complete map, as an edit of the map. */
export function onCompleteMap(layer: string, edit: CellEdit): MapCellEdit {
  const { subdivision, ...change } = edit
  return { ...change, cells: { [layer]: subdivision } }
}

/** The map with a cell edit applied. */
export function withCellEdit<M extends MapData>(map: M, edit: MapCellEdit): M {
  return Object.entries(edit.cells).reduce((next, [layer, cells]) => withMapCells(next, layer, cells), map)
}

/** The cells of a space holding cell `id`; refused when it has no such cell. */
function holding(map: MapSpace, id: string): { layer: string; cells: MapSubdivision } {
  const found = completeMapOf(map, map.space)
  if (!found.cells || MapCells.of(map).layerOf(id) !== map.space) throw new Error(`There is no cell "${id}".`)
  return { layer: map.space, cells: found.cells }
}

/** Cuts a cell in two (or more) along the line through `a` and `b`, in its space's pixels. */
export function splitMapCell(map: MapSpace, id: string, a: Point, b: Point): MapCellEdit {
  const { layer, cells } = holding(map, id)
  return onCompleteMap(layer, splitCell(cells, id, a, b))
}

/** Makes touching cells of one space one cell. */
export function mergeMapCells(map: MapSpace, ids: string[]): MapCellEdit {
  const [first] = ids.map((id) => holding(map, id))
  if (!first) throw new Error('Pick the cells to merge.')
  return onCompleteMap(first.layer, mergeCells(first.cells, ids))
}

/** Drags the border corner at `from` to `to`, in its space's pixels; the cells around it keep their ids. */
export function moveMapBorder(map: MapSpace, from: Point, to: Point): MapCellEdit {
  const found = completeMapOf(map, map.space)
  if (!found.cells) throw new Error('No cell border there.')
  return onCompleteMap(map.space, moveBorderPoint(found.cells, from, to))
}
