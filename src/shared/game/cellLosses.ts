import { carryOwners, type CellChange } from './cellEdits'

/** A world's region that loses cells when they are replaced. */
export interface CellLoss {
  world: string
  worldName: string
  region: string
  regionName: string
  cells: string[]
}

/** How one world uses a map's cells, for `cellLosses`. */
export interface CellUse {
  world: string
  worldName: string
  cellRegions?: Readonly<Record<string, string>>
  regionName(key: string): string
}

/**
 * Each region, per world, that loses cells to a change. Where the new cells take over from the old ones, regions stay in
 * place: only one left with no cell at all is lost.
 */
export function cellLosses(uses: readonly CellUse[], change: CellChange): CellLoss[] {
  const gone = new Set(change.removed)
  const byKey = new Map<string, CellLoss>()
  for (const use of uses) {
    const kept = new Set(change.keepsOwners ? Object.values(carryOwners(use.cellRegions ?? {}, change)) : [])
    for (const [cell, region] of Object.entries(use.cellRegions ?? {})) {
      if (!gone.has(cell) || kept.has(region)) continue
      const key = JSON.stringify([use.world, region])
      const loss = byKey.get(key) ?? { world: use.world, worldName: use.worldName, region, regionName: use.regionName(region), cells: [] }
      loss.cells.push(cell)
      byKey.set(key, loss)
    }
  }
  return [...byKey.values()]
}
