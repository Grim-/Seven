import type { Mover } from '../interfaces/Mover'
import type { Animate } from '../interfaces/Animate'
import { Component, registerComponent, type TooltipRow } from '../core'
import { movementMode, movementModes } from './movement'

export interface TravelPlan {
  mode: string
  seconds: number
}

export class Locomotion extends Component implements Animate, Mover {
  static readonly type: string = 'locomotion'
  static readonly LABEL: string = 'Locomotion'
  static readonly ICON: string = 'Footprints'
  static readonly DESCRIPTION: string = 'One way this body moves (walk, swim, sail, fly…) and how fast. Add one per way it can move.'
  static readonly PARAMS = {
    mode: { kind: 'choice' as const, get choices() { return movementModes().map((m) => m.id) }, get labels() { return Object.fromEntries(movementModes().map((m) => [m.id, m.label])) }, default: 'walk', description: 'How it moves.' },
    pace: { kind: 'number' as const, default: 400, min: 1, max: 100000, description: 'Map pixels it covers in one in-world hour this way.' }
  }

  animates(): true {
    return true
  }

  canApply(): true {
    return true
  }

  get mode(): string {
    return String(this.params.mode || 'walk')
  }

  get pace(): number {
    return Math.max(1, Number(this.params.pace) || 1)
  }

  plan(distance: number, traversal: string | null): TravelPlan | null {
    const mode = movementMode(this.mode)
    if (!mode || (traversal !== null && !mode.crosses(traversal))) return null
    return { mode: mode.id, seconds: mode.seconds(distance, this.pace) }
  }

  tooltipRows(): TooltipRow[] {
    return [{ label: movementMode(this.mode)?.label ?? this.mode, value: `${Math.round(this.pace)} px/h` }]
  }
}

registerComponent(Locomotion)
