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

/** Each region, per world, that has cells among `removed` (they go with the old cells). */
export function cellLosses(uses: readonly CellUse[], removed: readonly string[]): CellLoss[] {
  const gone = new Set(removed)
  const byKey = new Map<string, CellLoss>()
  for (const use of uses) {
    for (const [cell, region] of Object.entries(use.cellRegions ?? {})) {
      if (!gone.has(cell)) continue
      const key = JSON.stringify([use.world, region])
      const loss = byKey.get(key) ?? { world: use.world, worldName: use.worldName, region, regionName: use.regionName(region), cells: [] }
      loss.cells.push(cell)
      byKey.set(key, loss)
    }
  }
  return [...byKey.values()]
}
