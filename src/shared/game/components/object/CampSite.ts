import type { RestSpot, RestTerms } from '../../interfaces/RestSpot'
import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'

/**
 * Pure data-defined ECS component attachable to a Map Object (campfire, hearth, bedroll)
 * OR a carried Item (portable Camp Kit) to open the illustrated Camp / Rest Stage
 * with custom safety, respawn, and well-rested bonuses.
 */
export class CampSite extends Component implements RestSpot {
  static readonly type: string = 'camp_site'
  static readonly LABEL: string = 'Camp Site'
  static readonly ICON: string = 'Flame'
  static readonly DESCRIPTION: string =
    'Turns a Map Object or Item into a usable camp / rest station with configurable safety, respawn binding, and rest buffs.'
  static readonly PARAMS = {
    label: {
      kind: 'text' as const,
      default: '',
      description: 'Optional rest stage title (defaults to the host object or item name).'
    },
    safeForRest: {
      kind: 'flag' as const,
      default: true,
      description: 'When true, resting here is safe from camp ambushes.'
    },
    setsRespawn: {
      kind: 'flag' as const,
      default: true,
      description: 'When true, a long rest here binds the party respawn point.'
    },
    allowLongRest: {
      kind: 'flag' as const,
      default: true,
      description: 'Allows both long rests and short rests here.'
    },
    wellRestedBuff: {
      kind: 'template' as const,
      templateKind: 'buff',
      default: '',
      description: 'Optional catalog Buff ID granted upon long rest.'
    },
    costGold: {
      kind: 'number' as const,
      min: 0,
      max: 10000,
      default: 0,
      description: 'Optional gold fee to rest here (0 for free campfires).'
    }
  }

  get label(): string {
    return String(this.params.label || '').trim()
  }

  get safeForRest(): boolean {
    return this.params.safeForRest !== false
  }

  get setsRespawn(): boolean {
    return this.params.setsRespawn !== false
  }

  get allowLongRest(): boolean {
    return this.params.allowLongRest !== false
  }

  get wellRestedBuff(): string {
    return String(this.params.wellRestedBuff || '').trim()
  }

  get costGold(): number {
    const n = Number(this.params.costGold)
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
  }

  affordances(): Verb[] {
    return [{ id: 'rest', label: 'Rest at {name}', rank: 20 }]
  }

  restTerms(): RestTerms {
    return { allowLong: this.allowLongRest, costGold: this.costGold, setsRespawn: this.setsRespawn, wellRestedBuff: this.wellRestedBuff, safe: this.safeForRest }
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Camp', value: this.safeForRest ? 'Safe rest site' : 'Field camp' }
    ]
    if (this.wellRestedBuff) rows.push({ label: 'Bonus', value: this.wellRestedBuff })
    if (this.costGold > 0) rows.push({ label: 'Fee', value: `${this.costGold} GP` })
    return rows
  }
}

registerComponent(CampSite)
