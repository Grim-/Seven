import type { Charts } from '../../interfaces/Charts'
import type { Device } from '../../interfaces/Device'
import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import { WorldMapPieceView } from '../../views/defs/WorldMapPieceView'
import type { PieceView } from '../../views/PieceView'
import { NO_CHART, type ChartReach } from '../../../worldMap/ChartReach'
import { isCarried, isWorn } from '../Inventory'
import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'

/** Every map of a world, ground and all. */
const EVERY_MAP: ChartReach = { everyMap: true, maps: [], regions: [], ground: true }

/**
 * A map of the world its holder can look at: on an Item (a folded chart, an atlas) or a Character (a born
 * pathfinder). It shows the regions its reader has found, or reveals every map when `revealsAll` is on.
 */
export class WorldMap extends Component implements Device, Charts, ProvidesViews {
  static readonly type: string = 'world_map'
  static readonly LABEL: string = 'Map'
  static readonly ICON: string = 'Map'
  static readonly DESCRIPTION: string = 'Lets its holder look at the world\'s maps and see the regions they have found, or reveals every map of the world.'
  static readonly PARAMS = {
    title: {
      kind: 'text' as const,
      default: '',
      description: 'Title shown on the map (defaults to the host\'s name).'
    },
    revealsAll: {
      kind: 'flag' as const,
      default: false,
      description: 'Reveals every map of the world, ground and regions, not only the regions its reader has found.'
    },
    requiresEquipped: {
      kind: 'flag' as const,
      default: false,
      description: 'Must be worn to read, not just carried.'
    }
  }

  get title(): string {
    return String(this.params.title ?? '').trim() || (this.entity?.named ?? '')
  }

  get revealsAll(): boolean {
    return Boolean(this.params.revealsAll)
  }

  get requiresEquipped(): boolean {
    return Boolean(this.params.requiresEquipped)
  }

  views(): PieceView[] {
    return [new WorldMapPieceView(this)]
  }

  affordances(): Verb[] {
    return [{ id: 'read_map', label: 'Read {name}', rank: 40 }]
  }

  /** Works innate, worn, or anywhere on its holder when it need not be worn. */
  usable(): boolean {
    return !isCarried(this) || !this.requiresEquipped || isWorn(this)
  }

  /** Every map, while it can be read and reveals all; otherwise nothing beyond what its reader has found. */
  charts(): ChartReach {
    return this.usable() && this.revealsAll ? EVERY_MAP : NO_CHART
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Shows', value: this.revealsAll ? 'Every map' : 'Regions you have found' }]
    if (this.requiresEquipped) rows.push({ label: 'Use', value: 'Must be equipped' })
    return rows
  }
}

registerComponent(WorldMap)
