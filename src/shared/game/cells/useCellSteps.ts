import type { WorldMapUse } from '../../maps'
import type { TileArea } from '../../mapLayers/collision'
import { completeMapOf, withMapCells } from '../../mapLayers/completeMap'
import { cellsPast, trimmedTo, untrimmed } from '../../mapLayers/trim'
import { carryOwners, type CellChange } from '../cellEdits'
import { withCellEdit, type MapCellEdit } from './mapCellEdits'

/** A change to a world's copy of a map as one undo step: done, then undone back. Regions follow the cells they were on. */
export interface UseCellStep {
  done(use: WorldMapUse): WorldMapUse
  undone(use: WorldMapUse): WorldMapUse
}

/** The regions on the cells a change removes, to give back when it is undone. */
function ownersOf(use: WorldMapUse, removed: readonly string[]): Record<string, string> {
  const regions = use.cellRegions ?? {}
  return Object.fromEntries(removed.flatMap((id) => (regions[id] ? [[id, regions[id]]] : [])))
}

/** A cell edit (split, merge, move border, regenerate) on a world's copy of a map. */
export function cellEditStep(use: WorldMapUse, edit: MapCellEdit): UseCellStep {
  const cells = Object.keys(edit.cells).map((layer) => [layer, completeMapOf(use.instance, layer).cells] as const)
  const owners = ownersOf(use, edit.removed)
  return {
    done: (u) => ({ ...u, instance: withCellEdit(u.instance, edit), cellRegions: carryOwners(u.cellRegions ?? {}, edit) }),
    undone: (u) => {
      const cellRegions = { ...u.cellRegions }
      for (const id of edit.made) delete cellRegions[id]
      const instance = cells.reduce((map, [layer, was]) => withMapCells(map, layer, was), u.instance)
      return { ...u, instance, cellRegions: { ...cellRegions, ...owners } }
    }
  }
}

/** Cutting one map layer of a world's copy of a map back to `area`: the regions on the cells that go lose them. */
export function trimStep(use: WorldMapUse, layerId: string, area: TileArea): UseCellStep {
  const before = completeMapOf(use.instance, layerId)
  const after = completeMapOf(trimmedTo(use.instance, layerId, area), layerId)
  const regions = regionsStep(use, { removed: cellsPast(before, after.area), made: [], keepsOwners: false })
  return {
    done: (u) => regions.done({ ...u, instance: trimmedTo(u.instance, layerId, area) }),
    undone: (u) => regions.undone({ ...u, instance: untrimmed(u.instance, before, after) })
  }
}

/** The regions following a change to the map's cells (`cells`), the map itself changed elsewhere (in the store). */
export function regionsStep(use: WorldMapUse, cells: CellChange): UseCellStep {
  const owners = ownersOf(use, cells.removed)
  return {
    done: (u) => ({ ...u, cellRegions: carryOwners(u.cellRegions ?? {}, cells) }),
    undone: (u) => {
      const cellRegions = { ...u.cellRegions }
      for (const id of cells.made) delete cellRegions[id]
      return { ...u, cellRegions: { ...cellRegions, ...owners } }
    }
  }
}
