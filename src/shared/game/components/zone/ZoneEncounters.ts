import type { ZoneRule } from '../../interfaces/ZoneRule'
import { Component, registerComponent, type TooltipRow } from '../../core'

/**
 * Pure data-defined ECS component attached to a Region or Place governing
 * wandering encounters, camp ambushes, and night danger multipliers.
 */
export class ZoneEncounters extends Component implements ZoneRule<{ safety: { safeForRest: boolean } | null }> {
  static readonly type: string = 'zone.encounters'
  static readonly LABEL: string = 'Zone Encounters'
  static readonly ICON: string = 'Swords'
  static readonly DESCRIPTION: string =
    'Configures wandering encounter frequency, camp ambush risk, night danger scaling, and linked ambush world events.'
  static readonly PARAMS = {
    tableId: {
      kind: 'text' as const,
      default: '',
      description: 'Optional encounter or loot/bestiary table identifier for this zone.'
    },
    chancePerHour: {
      kind: 'number' as const,
      min: 0,
      max: 100,
      default: 0,
      description: 'Percentage chance per in-world hour of triggering a wandering encounter.'
    },
    chanceOnCamp: {
      kind: 'number' as const,
      min: 0,
      max: 100,
      default: 25,
      description: 'Percentage chance of an ambush when camping in the open here.'
    },
    nightMultiplier: {
      kind: 'number' as const,
      min: 0,
      max: 5,
      default: 1.5,
      description: 'Multiplier applied to encounter probability during night hours.'
    },
    ambushEventId: {
      kind: 'worldEvent' as const,
      default: '',
      description: 'Optional specific World Event ID to activate when an ambush triggers here.'
    },
    cooldownMinutes: {
      kind: 'number' as const,
      min: 0,
      max: 1440,
      default: 60,
      description: 'Minimum in-world minutes between wandering encounter checks firing.'
    }
  }

  get tableId(): string {
    return String(this.params.tableId || '').trim()
  }

  get chancePerHour(): number {
    const n = Number(this.params.chancePerHour)
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0
  }

  get chanceOnCamp(): number {
    const n = Number(this.params.chanceOnCamp)
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 25
  }

  get nightMultiplier(): number {
    const n = Number(this.params.nightMultiplier)
    return Number.isFinite(n) ? Math.max(0, Math.min(5, n)) : 1.5
  }

  get ambushEventId(): string {
    return String(this.params.ambushEventId || '').trim()
  }

  get cooldownMinutes(): number {
    const n = Number(this.params.cooldownMinutes)
    return Number.isFinite(n) ? Math.max(0, n) : 60
  }

  overridesRegion(): boolean {
    return true
  }

  zoneNotes(stack: { safety: { safeForRest: boolean } | null }): string[] {
    const bits: string[] = []
    if (this.chancePerHour > 0) bits.push(`${this.chancePerHour}%/hr wandering encounters`)
    if (this.chanceOnCamp > 0 && !stack.safety?.safeForRest) bits.push(`${this.chanceOnCamp}% camp ambush risk`)
    return bits.length ? [`Danger: ${bits.join(', ')}`] : []
  }


  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = []
    if (this.chancePerHour > 0) rows.push({ label: 'Patrol Risk', value: `${this.chancePerHour}% / hr` })
    if (this.chanceOnCamp > 0) rows.push({ label: 'Camp Ambush', value: `${this.chanceOnCamp}%` })
    if (this.nightMultiplier !== 1) rows.push({ label: 'Night Danger', value: `×${this.nightMultiplier}` })
    if (this.tableId) rows.push({ label: 'Table', value: this.tableId })
    return rows
  }
}

registerComponent(ZoneEncounters)
