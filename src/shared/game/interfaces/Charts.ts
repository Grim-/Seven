import type { ChartReach } from '../../worldMap/ChartReach'
import { hasMethods } from './hasMethods'

/** Reveals part of a world's maps to whoever has it: a folded chart, an atlas, a born pathfinder. */
export interface Charts {
  /** What it shows of this world's maps now; nothing while it can't be used. */
  charts(world: string): ChartReach
}

export const isCharts = <T>(value: T): value is T & Charts => hasMethods(value, 'charts')
