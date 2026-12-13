import { Component, registerComponent, type TooltipRow } from '../../core'
import { PART_OBJECTS } from '../../partGroups'

/**
 * Pure data-defined ECS component allowing spells or items dealing matching
 * damage types (default `fire`) to ignite a Map Object diegetically,
 * flipping its object state flag (e.g. burning down wooden barricades or webs).
 */
export class Flammable extends Component {
  static readonly type: string = 'flammable'
  static readonly LABEL: string = 'Flammable'
  static readonly ICON: string = 'Flame'
  static readonly GROUP = PART_OBJECTS
  static readonly DESCRIPTION: string =
    'Ignites when struck by an ability dealing a matching damage type (e.g. fire), flipping its object state flag and optionally burning away.'
  static readonly PARAMS = {
    ignitesOn: {
      kind: 'list' as const,
      of: { kind: 'text' as const, default: 'fire', description: 'Damage type ID that ignites this object.' },
      default: ['fire'] as string[],
      description: 'Damage type IDs that ignite this object when hit by an ability.'
    },
    burnFlag: {
      kind: 'storyFlag' as const,
      default: 'burned',
      description: 'Object flag flipped to true when ignited (drives ObjectStateRule collision/image swap).'
    },
    destroysOnBurn: {
      kind: 'flag' as const,
      default: true,
      description: 'Marks the object destroyed when ignited.'
    },
    burnMessage: {
      kind: 'text' as const,
      default: 'Flames catch and consume it!',
      description: 'Narrative feedback shown when ignited.'
    }
  }

  get ignitesOn(): string[] {
    const raw = this.params.ignitesOn
    return Array.isArray(raw) && raw.length ? raw.map((s) => String(s).trim().toLowerCase()).filter(Boolean) : ['fire']
  }

  get burnFlag(): string {
    return String(this.params.burnFlag || 'burned').trim()
  }

  get destroysOnBurn(): boolean {
    return this.params.destroysOnBurn !== false
  }

  get burnMessage(): string {
    return String(this.params.burnMessage || 'Flames catch and consume it!').trim()
  }

  tooltipRows(): TooltipRow[] {
    return [
      { label: 'Flammable', value: `Ignites on ${this.ignitesOn.join(', ')}` }
    ]
  }
}

registerComponent(Flammable)
