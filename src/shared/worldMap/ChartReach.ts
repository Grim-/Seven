/** What a chart shows of a world's maps: maps whole, regions by key, and their ground or only their borders and names. */
export interface ChartReach {
  /** Every map of the world. */
  everyMap: boolean
  /** Maps shown whole, by id. */
  maps: readonly string[]
  /** Regions shown, by key. */
  regions: readonly string[]
  /** Whether the ground is shown, or only region borders and names. */
  ground: boolean
}

/** A chart that shows nothing. */
export const NO_CHART: ChartReach = { everyMap: false, maps: [], regions: [], ground: false }
