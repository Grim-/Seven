import type { MapData, MapSpace } from '../../maps'
import { completeMapOf, withMapCells } from '../../mapLayers/completeMap'
import type { Point } from '../../shapes'
import { mergeCells, moveBorderPoint, splitCell, type CellChange, type CellEdit } from '../cellEdits'
import type { MapCell, MapSubdivision } from '../geography'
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

/**
 * Finds the cells a dragged knife segment `a → b` will split:
 * - Starting outside a cell (or in a neighbour) and slicing through 1 or more cells picks every cell whose interior
 *   along `a → b` both entered across a border and exited across a border.
 * - Dragging wholly inside one single cell picks that single cell.
 */
export function cellsToSplitAlong(map: MapSpace, a: Point, b: Point): MapCell[] {
  if (a.x === b.x && a.y === b.y) return []
  const reader = MapCells.of(map)
  const cuts = reader.crossings(a, b)
  if (cuts.length < 2) return []
  const spans = new Map<string, { cell: MapCell; entered: boolean; exited: boolean }>()
  for (let i = 1; i < cuts.length; i++) {
    const p = cuts[i - 1]
    const q = cuts[i]
    if (Math.hypot(q.x - p.x, q.y - p.y) < 1e-4) continue
    const cell = reader.at({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
    if (!cell || reader.layerOf(cell.id) !== map.space) continue
    const prev = spans.get(cell.id)
    const entered = (prev?.entered ?? false) || i - 1 > 0
    const exited = (prev?.exited ?? false) || i < cuts.length - 1
    spans.set(cell.id, { cell, entered, exited })
  }
  if (spans.size === 1) {
    const only = [...spans.values()][0]
    return only ? [only.cell] : []
  }
  return [...spans.values()].filter((s) => s.entered && s.exited).map((s) => s.cell)
}

/** Splits every cell cleanly sliced by the dragged knife line `a → b` in one atomic `MapCellEdit`, preserving per-cell owners. */
export function splitMapCellsAlong(map: MapSpace, a: Point, b: Point): MapCellEdit {
  const targets = cellsToSplitAlong(map, a, b)
  if (!targets.length) throw new Error('Drag across at least one cell from edge to edge to split it.')
  if (targets.length === 1) return splitMapCell(map, targets[0].id, a, b)
  const found = completeMapOf(map, map.space)
  if (!found.cells) throw new Error('This map has no cells.')
  let subdivision = found.cells
  const removed: string[] = []
  const made: string[] = []
  const parentOf: Record<string, string> = {}
  for (const cell of targets) {
    const step = splitCell(subdivision, cell.id, a, b)
    subdivision = step.subdivision
    removed.push(...step.removed)
    made.push(...step.made)
    for (const m of step.made) parentOf[m] = cell.id
  }
  return {
    cells: { [map.space]: subdivision },
    removed,
    made,
    changed: [],
    keepsOwners: true,
    parentOf
  }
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
