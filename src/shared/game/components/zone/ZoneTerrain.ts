import { Component, registerComponent, type TooltipRow } from '../../core'

/**
 * Pure data-defined ECS component controlling movement speed, difficult terrain,
 * and traversal requirements for a Region or Place.
 */
export class ZoneTerrain extends Component {
  static readonly type: string = 'zone.terrain'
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

  get requiredTag(): string {
    return String(this.params.requiredTag || '').trim()
  }

  get travelCostNote(): string {
    return String(this.params.travelCostNote || '').trim()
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
