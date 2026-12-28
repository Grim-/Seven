import { ZonePiece } from './Zone'
import type { ZoneRule } from '../../interfaces/ZoneRule'
import { registerComponent, type ConditionDef, type TooltipRow } from '../../core'
import { traversalKinds } from '../movement'

/**
 * Pure data-defined ECS component controlling movement speed, difficult terrain,
 * and traversal requirements for a Region or Place.
 */
export class ZoneTerrain extends ZonePiece implements ZoneRule {
  static readonly type: string = 'zone.terrain'
  static readonly LABEL: string = 'Zone Terrain'
  static readonly ICON: string = 'Footprints'
  static readonly DESCRIPTION: string =
    'Modifies walking speed and traversal requirements inside a Region or Place (e.g. boggy marsh, deep snow, paved king’s road).'
  static readonly PARAMS = {
    speedMultiplier: {
      kind: 'number' as const,
      min: 0.2,
      max: 2.5,
      default: 1,
      description: 'Movement speed multiplier while walking through this zone (0.5 = half speed, 1.25 = brisk road).'
    },
    difficultTerrain: {
      kind: 'flag' as const,
      default: false,
      description: 'Marks this zone as difficult terrain for narration and combat.'
    },
    traversal: {
      kind: 'choice' as const,
      get choices() {
        return traversalKinds().map((t) => t.id)
      },
      get labels() {
        return Object.fromEntries(traversalKinds().map((t) => [t.id, t.label]))
      },
      default: 'ground',
      description: 'What kind of ground this is; only bodies with a way of moving that crosses it can travel here (water needs swim, sail or fly).'
    },
    requires: {
      kind: 'conditions' as const,
      default: [],
      description: 'Conditions a traveller must meet to pass through.',
      section: 'Conditions'
    },
    requiredTag: {
      kind: 'gameTag' as const,
      default: '',
      description: 'Optional tag an actor needs to traverse unimpeded (e.g. swimming, flying, cold_gear).'
    },
    travelCostNote: {
      kind: 'text' as const,
      default: '',
      description: 'Short narrative note describing the footing or travel conditions for the DM.'
    }
  }

  get speedMultiplier(): number {
    const n = Number(this.params.speedMultiplier)
    return Number.isFinite(n) ? Math.max(0.2, Math.min(2.5, n)) : 1
  }

  get difficultTerrain(): boolean {
    return Boolean(this.params.difficultTerrain)
  }

  get traversal(): string {
    return String(this.params.traversal || 'ground')
  }

  get requires(): ConditionDef[] {
    return (this.params.requires as ConditionDef[]) ?? []
  }

  get requiredTag(): string {
    return String(this.params.requiredTag || '').trim()
  }

  get travelCostNote(): string {
    return String(this.params.travelCostNote || '').trim()
  }

  overridesRegion(): boolean {
    return true
  }

  zoneNotes(): string[] {
    if (this.speedMultiplier === 1 && !this.difficultTerrain && !this.travelCostNote) return []
    const parts: string[] = []
    if (this.difficultTerrain) parts.push('difficult terrain')
    if (this.speedMultiplier !== 1) parts.push(`${Math.round(this.speedMultiplier * 100)}% movement speed`)
    if (this.requiredTag) parts.push(`requires ${this.requiredTag}`)
    if (this.travelCostNote) parts.push(this.travelCostNote)
    return [`Terrain: ${parts.join(', ')}`]
  }


  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [
      { label: 'Movement', value: `${Math.round(this.speedMultiplier * 100)}% speed` }
    ]
    if (this.difficultTerrain) rows.push({ label: 'Footing', value: 'Difficult terrain' })
    if (this.requiredTag) rows.push({ label: 'Needs', value: this.requiredTag })
    if (this.travelCostNote) rows.push({ label: 'Condition', value: this.travelCostNote })
    return rows
  }
}

registerComponent(ZoneTerrain)
