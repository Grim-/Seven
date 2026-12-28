import type { Device } from '../../interfaces/Device'
import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import { CommunicatorView } from '../../views/defs/CommunicatorView'
import type { PieceView } from '../../views/PieceView'
import { isCarried, isWorn } from '../Inventory'
import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'

export type CommunicatorChannel = 'arcane' | 'voice' | 'text' | 'telepathy'
export type CommunicatorRange = 'world' | 'region' | 'map'

/**
 * Pure data-defined ECS component granting long-distance communication capability.
 * Attachable to any Item (e.g. Sending Stone, Mobile Phone, Whispering Mirror),
 * any Map Object (e.g. Scrying Basin, Payphone), or directly onto a Character/Creature
 * (e.g. innate Telepathy or neural link).
 */
export class Communicator extends Component implements Device, ProvidesViews {
  static readonly type: string = 'communicator'
  static readonly LABEL: string = 'Communicator'
  static readonly ICON: string = 'Radio'
  static readonly DESCRIPTION: string =
    'Grants long-distance communication beyond physical earshot when held, worn, or attached to an entity or map object.'
  static readonly PARAMS = {
    deviceTitle: {
      kind: 'text' as const,
      default: '',
      description: 'Optional display title for this communicator (defaults to the host item name).'
    },
    channel: {
      kind: 'choice' as const,
      default: 'arcane',
      choices: ['arcane', 'voice', 'text', 'telepathy'],
      description: 'Medium used to transmit messages.'
    },
    range: {
      kind: 'choice' as const,
      default: 'world',
      choices: ['world', 'region', 'map'],
      description: 'How far transmissions reach.'
    },
    requiresEquipped: {
      kind: 'flag' as const,
      default: false,
      description: 'Must be worn to work, not just carried.'
    },
    canContactDead: {
      kind: 'flag' as const,
      default: false,
      description: 'Can reach the dead (a séance mirror, a necromantic relay).'
    }
  }

  get deviceTitle(): string {
    return String(this.params.deviceTitle || '').trim()
  }

  get channel(): CommunicatorChannel {
    const raw = String(this.params.channel || 'arcane')
    if (raw === 'voice' || raw === 'text' || raw === 'telepathy') return raw
    return 'arcane'
  }

  get range(): CommunicatorRange {
    const raw = String(this.params.range || 'world')
    if (raw === 'region' || raw === 'map') return raw
    return 'world'
  }

  get requiresEquipped(): boolean {
    return Boolean(this.params.requiresEquipped)
  }

  get canContactDead(): boolean {
    return Boolean(this.params.canContactDead)
  }

  views(): PieceView[] {
    return [new CommunicatorView(this)]
  }

  affordances(): Verb[] {
    return [{ id: 'contact', label: 'Use {name}', rank: 40 }]
  }

  /** Works innate, worn, or anywhere on its holder when it need not be worn. */
  usable(): boolean {
    return !isCarried(this) || !this.requiresEquipped || isWorn(this)
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Channel', value: this.channel },
      { label: 'Range', value: this.range }
    ]
    if (this.canContactDead) rows.push({ label: 'Medium', value: 'Reaches the fallen' })
    if (this.requiresEquipped) rows.push({ label: 'Use', value: 'Must be equipped' })
    return rows
  }
}

registerComponent(Communicator)
