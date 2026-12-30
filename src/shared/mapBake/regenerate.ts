import { regenerateCells } from '../game/cellEdits'
import type { CellArea } from '../game/cells/CellGrid'
import { areaShared, areaUnder } from '../mapLayers/area'
import { chunkKeysOver } from '../mapLayers/chunk'
import type { MapCellEdit } from '../game/cells/mapCellEdits'
import type { TerrainSource } from '../game/mapTerrain'
import type { MapSpace } from '../maps'
import { collisionLayersIn } from '../mapLayers/collision'
import type { MapSubdivision } from '../game/geography'
import { sameValue } from '../sameValue'
import { bakeCells } from './bake'

/**
 * Remaking a space's cells from its terrain as it is now: the chunks that `area` (the space's pixels) reaches into, or
 * all of its cells with no area. A space with no cells yet gets all of its own.
 * Remaking all of them, a chunk whose cells come out as they were keeps its own. A new cell takes over
 * what was on the cell that covered its spot. The map is untouched until the edit is applied.
 */
export async function regenerateMapCells(map: MapSpace, terrain: TerrainSource, area: CellArea | null): Promise<MapCellEdit> {
  const parentOf: Record<string, string> = {}
  const edit: MapCellEdit = { cells: {}, removed: [], made: [], changed: [], keepsOwners: true, parentOf }
  for (const layer of collisionLayersIn(map.layers)) {
    const old = layer.cells
    const within = area && areaShared(layer.area, areaUnder(area, map.tile))
    if (area && !within) continue
    const only = within && old ? chunkKeysOver(within) : null
    if (only && !only.length) continue
    const fresh = await bakeCells(map, layer.id, terrain, only)
    const remade = old ? (only ?? sameLayoutChanges(old, fresh)) : null
    const one = old && remade ? regenerateCells(old, fresh, remade) : regenerateCells(old ?? { ...fresh, chunks: {} }, fresh)
    edit.cells[layer.id] = one.subdivision
    edit.removed.push(...one.removed)
    edit.made.push(...one.made)
    Object.assign(parentOf, one.parentOf)
  }
  if (!Object.keys(edit.cells).length) throw new Error('There is no map there to remake the cells of.')
  return edit
}

/**
 * Remaking all of a complete map's cells laid out as before (the same chunks): the chunks whose cells came out
 * otherwise; those that came out as they were keep their cells, and whatever is on them. Null when the layout changed.
 */
function sameLayoutChanges(old: MapSubdivision, fresh: MapSubdivision): string[] | null {
  const { chunkWidth, chunkHeight } = old.parameters
  const now = fresh.parameters
  if (chunkWidth !== now.chunkWidth || chunkHeight !== now.chunkHeight) return null
  return [...new Set([...Object.keys(old.chunks), ...Object.keys(fresh.chunks)])].filter((key) => !sameValue(old.chunks[key], fresh.chunks[key]))
}