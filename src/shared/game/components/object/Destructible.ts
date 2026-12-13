import { Component, registerComponent, type TooltipRow } from '../../core'
import { PART_OBJECTS } from '../../partGroups'

/**
 * Pure data-defined ECS component giving a Map Object hit points, damage
 * vulnerabilities/immunities, and a broken state flag so players can smash
 * cracked walls, crates, or barriers with real abilities.
 */
export class Destructible extends Component {
  static readonly type: string = 'destructible'
  static readonly LABEL: string = 'Destructible'
  static readonly ICON: string = 'Hammer'
  static readonly GROUP = PART_OBJECTS
  static readonly DESCRIPTION: string =
    'Gives a Map Object hit points so abilities and attacks can damage and break it, flipping its broken state flag.'
  static readonly PARAMS = {
    maxHp: {
      kind: 'number' as const,
      min: 1,
      max: 10000,
      default: 15,
      description: 'Maximum hit points before this object shatters or collapses.'
    },
    vulnerableTo: {
      kind: 'list' as const,
      of: { kind: 'text' as const, default: '', description: 'Damage type ID dealing double damage.' },
      default: [] as string[],
      description: 'Damage types that deal double damage to this object.'
    },
    immuneTo: {
      kind: 'list' as const,
      of: { kind: 'text' as const, default: '', description: 'Damage type ID this object ignores.' },
      default: [] as string[],
      description: 'Damage types that deal zero damage to this object.'
    },
    brokenFlag: {
      kind: 'storyFlag' as const,
      default: 'broken',
      description: 'Object flag set to true when HP reaches 0 (drives ObjectStateRule collision/image swap).'
    },
    breakMessage: {
      kind: 'text' as const,
      default: 'It splinters apart!',
      description: 'Narrative message shown when destroyed.'
    }
  }

  get maxHp(): number {
    const n = Number(this.params.maxHp)
    return Number.isFinite(n) ? Math.max(1, Math.round(n)) : 15
  }

  get vulnerableTo(): string[] {
    const raw = this.params.vulnerableTo
    return Array.isArray(raw) ? raw.map((s) => String(s).trim().toLowerCase()).filter(Boolean) : []
  }

  get immuneTo(): string[] {
    const raw = this.params.immuneTo
    return Array.isArray(raw) ? raw.map((s) => String(s).trim().toLowerCase()).filter(Boolean) : []
  }

  get brokenFlag(): string {
    return String(this.params.brokenFlag || 'broken').trim()
  }

  get breakMessage(): string {
    return String(this.params.breakMessage || 'It splinters apart!').trim()
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Durability', value: `${this.maxHp} HP` }]
    if (this.vulnerableTo.length) rows.push({ label: 'Vulnerable', value: this.vulnerableTo.join(', ') })
    if (this.immuneTo.length) rows.push({ label: 'Immune', value: this.immuneTo.join(', ') })
    return rows
  }
}

registerComponent(Destructible)
