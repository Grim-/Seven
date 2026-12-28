import type { Device } from '../../interfaces/Device'
import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import { CommandTablePieceView } from '../../views/defs/CommandTablePieceView'
import type { PieceView } from '../../views/PieceView'
import { isCarried, isWorn } from '../Inventory'
import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'

/**
 * Pure data-defined ECS component attachable to a Map Object (War Table, Council Desk,
 * Command Banner), a Place (War Room / Keep Hall), OR a carried/equipped Item
 * (Commander's Signet / Dispatch Stone).
 * Opens the illustrated Command Table stage ONLY if the interacting character holds
 * a qualifying `faction_authority` ECS component.
 */
export class CommandTable extends Component implements Device, ProvidesViews {
  static readonly type: string = 'command_table'
  static readonly LABEL: string = 'Command Table'
  static readonly ICON: string = 'Crown'
  static readonly DESCRIPTION: string =
    'A war table for one faction: those with authority in it issue decrees and convene summits from here.'
  static readonly PARAMS = {
    title: {
      kind: 'text' as const,
      default: 'War Room Table',
      description: 'Display title shown on the Command Table stage.'
    },
    subtitle: {
      kind: 'text' as const,
      default: '',
      description: 'Optional atmospheric subtitle shown beneath the War Room title.'
    },
    factionId: {
      kind: 'worldFaction' as const,
      default: '',
      description: 'The faction commanded from this table. Without one it cannot be used.'
    },
    requiredRank: {
      kind: 'factionRank' as const,
      faction: 'factionId',
      default: '',
      description: 'Lowest rank on the faction\'s ladder that can command from it. Empty: any rank.'
    },
    backdropImage: {
      kind: 'image' as const,
      default: '',
      description: 'Optional full-bleed painted War Room / Council Chamber backdrop.'
    },
    requiresEquipped: {
      kind: 'flag' as const,
      default: false,
      description: 'When attached to a field Item, requires the item to be equipped rather than carried in a pack.'
    }
  }

  get title(): string {
    return String(this.params.title ?? '').trim() || (this.entity?.named ?? '')
  }

  get subtitle(): string {
    return String(this.params.subtitle || '').trim()
  }

  get factionId(): string {
    return String(this.params.factionId || '').trim()
  }

  get requiredRank(): string {
    return String(this.params.requiredRank ?? '').trim()
  }

  get backdropImage(): string {
    return String(this.params.backdropImage || '').trim()
  }

  get requiresEquipped(): boolean {
    return Boolean(this.params.requiresEquipped)
  }

  views(): PieceView[] {
    return this.factionId ? [new CommandTablePieceView(this)] : []
  }

  affordances(): Verb[] {
    return this.factionId ? [{ id: 'command', label: 'Command from {name}', rank: 30 }] : []
  }

  /** Works innate, worn, or anywhere on its holder when it need not be worn. */
  usable(): boolean {
    return !isCarried(this) || !this.requiresEquipped || isWorn(this)
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Command', value: this.title },
      { label: 'Faction', value: this.factionId || 'None: cannot be used' }
    ]
    if (this.requiredRank) rows.push({ label: 'Requires', value: `${this.requiredRank} or higher` })
    return rows
  }
}

registerComponent(CommandTable)
