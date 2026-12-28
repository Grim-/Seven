import { ZonePiece } from './Zone'
import { BUFF_TEMPLATES } from '../../templateKinds'
import type { ZoneRule } from '../../interfaces/ZoneRule'
import type { RestSpot, RestTerms } from '../../interfaces/RestSpot'
import { registerComponent, type TooltipRow } from '../../core'

/**
 * Pure data-defined ECS component attached to a Region or Place controlling
 * rest safety, respawn binding, well-rested buffs, and ambush likelihood.
 */
export class ZoneSafety extends ZonePiece implements ZoneRule, RestSpot {
  static readonly type: string = 'zone.safety'
  static readonly LABEL: string = 'Zone Safety'
  static readonly ICON: string = 'ShieldCheck'
  static readonly DESCRIPTION: string =
    'Defines whether a Region or Place is safe for resting, sets respawn points, counts as indoors, and adjusts ambush risk.'
  static readonly PARAMS = {
    safeForRest: {
      kind: 'flag' as const,
      default: false,
      description: 'When true, short and long rests here are safe (no camp ambush rolls).'
    },
    setsRespawn: {
      kind: 'flag' as const,
      default: false,
      description: 'When true, taking a long rest here binds the party respawn point.'
    },
    indoors: {
      kind: 'flag' as const,
      default: false,
      description: 'Shelters occupants from outdoor weather and outdoor-only Region auras.'
    },
    wellRestedBuff: {
      kind: 'template' as const,
      templateKind: BUFF_TEMPLATES,
      default: '',
      description: 'Buff granted after a long rest here.'
    },
    ambushChancePct: {
      kind: 'number' as const,
      min: 0,
      max: 100,
      default: 25,
      description: 'Base percentage chance of an ambush interrupting an unsafe rest (0–100).'
    }
  }

  get safeForRest(): boolean {
    return Boolean(this.params.safeForRest)
  }

  get setsRespawn(): boolean {
    return Boolean(this.params.setsRespawn)
  }

  get indoors(): boolean {
    return Boolean(this.params.indoors)
  }

  get wellRestedBuff(): string {
    return String(this.params.wellRestedBuff || '').trim()
  }

  get ambushChancePct(): number {
    const n = Number(this.params.ambushChancePct)
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 25
  }

  overridesRegion(): boolean {
    return true
  }

  zoneNotes(): string[] {
    if (this.safeForRest) return [this.indoors ? 'Safe indoor haven (rests are safe)' : 'Safe haven (rests are safe)']
    return this.indoors ? ['Indoors / sheltered'] : []
  }

  restTerms(): RestTerms {
    return { allowLong: true, costGold: 0, setsRespawn: this.setsRespawn, wellRestedBuff: this.wellRestedBuff, safe: this.safeForRest }
  }


  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Safety', value: this.safeForRest ? 'Safe haven' : `Wild (${this.ambushChancePct}% ambush)` }
    ]
    if (this.indoors) rows.push({ label: 'Shelter', value: 'Indoors' })
    if (this.setsRespawn) rows.push({ label: 'Respawn', value: 'Binds on long rest' })
    if (this.wellRestedBuff) rows.push({ label: 'Rest Bonus', value: this.wellRestedBuff })
    return rows
  }
}

registerComponent(ZoneSafety)
