import { ZonePiece } from './Zone'
import { BUFF_TEMPLATES } from '../../templateKinds'
import type { ZoneRule } from '../../interfaces/ZoneRule'
import { registerComponent, type TooltipRow } from '../../core'

export type ZoneAuraMode = 'apply' | 'cleanse'

/**
 * Pure data-defined ECS component attached to a Region or Place that periodically
 * applies a catalog Buff (e.g. Undead Rot, Chilling Fog, Arcane Inspiration) OR
 * cleanses matching Buffs/tags after passing time inside the zone (e.g. Hallowed Shrine).
 */
export class ZoneAura extends ZonePiece implements ZoneRule {
  static readonly type: string = 'zone.aura'
  static readonly LABEL: string = 'Zone Aura'
  static readonly ICON: string = 'Sparkles'
  static readonly DESCRIPTION: string =
    'Applies a catalog Buff over time or cleanses specific Buffs/tags as characters spend time in this Region or Place.'
  static readonly PARAMS = {
    mode: {
      kind: 'choice' as const,
      default: 'apply',
      choices: ['apply', 'cleanse'],
      description: 'Whether this zone applies a buff or cleanses existing afflictions.'
    },
    buffId: {
      kind: 'template' as const,
      templateKind: BUFF_TEMPLATES,
      default: '',
      description: 'Buff to apply, or to cleanse.'
    },
    cleanseTags: {
      kind: 'list' as const,
      of: { kind: 'gameTag' as const, default: '', description: 'Buff tag to cleanse.' },
      default: [] as string[],
      description: 'When mode is cleanse, removes any active Buff carrying one of these tags.'
    },
    intervalMinutes: {
      kind: 'number' as const,
      min: 1,
      max: 1440,
      default: 30,
      description: 'In-world minutes between aura ticks.'
    },
    onlyOutdoors: {
      kind: 'flag' as const,
      default: false,
      description: 'When true, characters sheltered inside an indoors Place are protected from this aura.'
    },
    flavorText: {
      kind: 'text' as const,
      default: '',
      description: 'Optional narrative cue shown when this aura takes effect.'
    }
  }

  get mode(): ZoneAuraMode {
    return String(this.params.mode) === 'cleanse' ? 'cleanse' : 'apply'
  }

  get buffId(): string {
    return String(this.params.buffId || '').trim()
  }

  get cleanseTags(): string[] {
    const raw = this.params.cleanseTags
    return Array.isArray(raw) ? raw.map((t) => String(t).trim()).filter(Boolean) : []
  }

  get intervalMinutes(): number {
    const n = Number(this.params.intervalMinutes)
    return Number.isFinite(n) ? Math.max(1, n) : 30
  }

  get onlyOutdoors(): boolean {
    return Boolean(this.params.onlyOutdoors)
  }

  get flavorText(): string {
    return String(this.params.flavorText || '').trim()
  }

  overridesRegion(): boolean {
    return false
  }

  zoneNotes(): string[] {
    if (this.mode === 'apply' && this.buffId) return [`Zone aura: applies ${this.buffId} every ${this.intervalMinutes} min${this.flavorText ? ` (${this.flavorText})` : ''}`]
    if (this.mode === 'cleanse') return [`Zone aura: cleanses ${this.cleanseTags.length ? this.cleanseTags.join(', ') : this.buffId || 'afflictions'} over ${this.intervalMinutes} min`]
    return []
  }


  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Aura', value: this.mode === 'cleanse' ? 'Cleanses afflictions' : `Applies ${this.buffId || 'effect'}` },
      { label: 'Cadence', value: `Every ${this.intervalMinutes} min` }
    ]
    if (this.mode === 'cleanse' && this.cleanseTags.length) {
      rows.push({ label: 'Purifies', value: this.cleanseTags.join(', ') })
    }
    if (this.onlyOutdoors) rows.push({ label: 'Exposure', value: 'Outdoors only' })
    return rows
  }
}

registerComponent(ZoneAura)
