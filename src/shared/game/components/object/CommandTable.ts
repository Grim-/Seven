import type { Device } from '../../interfaces/Device'
import { isCarried, isWorn } from '../Inventory'
import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'
import { AUTHORITY_RANKS, type FactionAuthorityRank } from '../FactionAuthority'

/**
 * Pure data-defined ECS component attachable to a Map Object (War Table, Council Desk,
 * Command Banner), a Place (War Room / Keep Hall), OR a carried/equipped Item
 * (Commander's Signet / Dispatch Stone).
 * Opens the illustrated Command Table stage ONLY if the interacting character holds
 * a qualifying `faction_authority` ECS component.
 */
export class CommandTable extends Component implements Device {
  static readonly type: string = 'command_table'
  static readonly LABEL: string = 'Command Table'
  static readonly ICON: string = 'Crown'
  static readonly DESCRIPTION: string =
    'Turns a Map Object, Place, or field Item into an interactive Faction Command Table for characters holding earned `faction_authority`.'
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
      description: 'Optional specific Faction ID bound to this table (blank = uses the actor’s highest earned authority).'
    },
    requiredRank: {
      kind: 'choice' as const,
      default: 'envoy',
      choices: ['envoy', 'officer', 'steward', 'leader'],
      description: 'Minimum `faction_authority` rank required to command from this station.'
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
    return String(this.params.title || 'War Room Table').trim()
  }

  get subtitle(): string {
    return String(this.params.subtitle || '').trim()
  }

  get factionId(): string {
    return String(this.params.factionId || '').trim()
  }

  get requiredRank(): FactionAuthorityRank {
    const raw = String(this.params.requiredRank || 'envoy') as FactionAuthorityRank
    return AUTHORITY_RANKS.includes(raw) ? raw : 'envoy'
  }

  get backdropImage(): string {
    return String(this.params.backdropImage || '').trim()
  }

  get requiresEquipped(): boolean {
    return Boolean(this.params.requiresEquipped)
  }

  affordances(): Verb[] {
    return [{ id: 'command', label: 'Command from {name}', rank: 30 }]
  }

  /** Works innate, worn, or anywhere on its holder when it need not be worn. */
  usable(): boolean {
    return !isCarried(this) || !this.requiresEquipped || isWorn(this)
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Command', value: this.title },
      { label: 'Requires', value: `${this.requiredRank}+ authority` }
    ]
    if (this.factionId) rows.push({ label: 'Faction', value: this.factionId })
    return rows
  }
}

registerComponent(CommandTable)
