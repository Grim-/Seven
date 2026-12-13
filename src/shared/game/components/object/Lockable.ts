import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'
import { PART_OBJECTS } from '../../partGroups'

/**
 * Pure data-defined ECS component locking a Map Object (chest, door, gate, cabinet)
 * behind a key item, lockpick check, or brute-force attempt.
 */
export class Lockable extends Component {
  static readonly type: string = 'lockable'
  static readonly LABEL: string = 'Lockable'
  static readonly ICON: string = 'Lock'
  static readonly GROUP = PART_OBJECTS
  static readonly DESCRIPTION: string =
    'Locks a Map Object or container until unlocked with a matching key item, skill check, or forced open.'
  static readonly PARAMS = {
    locked: {
      kind: 'flag' as const,
      default: true,
      description: 'Whether this object begins locked.'
    },
    dc: {
      kind: 'number' as const,
      min: 1,
      max: 40,
      default: 13,
      description: 'Difficulty Class to pick or force this lock.'
    },
    skill: {
      kind: 'text' as const,
      default: 'sleight_of_hand',
      description: 'Skill or stat key rolled when picking the lock.'
    },
    keyItemId: {
      kind: 'template' as const,
      templateKind: 'item',
      default: '',
      description: 'Optional catalog Item template ID that unlocks this object automatically.'
    },
    consumeKey: {
      kind: 'flag' as const,
      default: false,
      description: 'When true, using the key removes one copy from inventory.'
    },
    breakable: {
      kind: 'flag' as const,
      default: true,
      description: 'Allows attempting to force or smash the lock open.'
    },
    unlockedFlag: {
      kind: 'storyFlag' as const,
      default: 'unlocked',
      description: 'Object state flag set to true once unlocked (triggers ObjectStateRule visuals/collision).'
    },
    lockedMessage: {
      kind: 'text' as const,
      default: 'The lock holds fast.',
      description: 'Narrative cue shown when attempting to open while locked.'
    }
  }

  get locked(): boolean {
    return this.params.locked !== false
  }

  get dc(): number {
    const n = Number(this.params.dc)
    return Number.isFinite(n) ? Math.max(1, Math.min(40, Math.round(n))) : 13
  }

  get skill(): string {
    return String(this.params.skill || 'sleight_of_hand').trim()
  }

  get keyItemId(): string {
    return String(this.params.keyItemId || '').trim()
  }

  get consumeKey(): boolean {
    return Boolean(this.params.consumeKey)
  }

  get breakable(): boolean {
    return this.params.breakable !== false
  }

  get unlockedFlag(): string {
    return String(this.params.unlockedFlag || 'unlocked').trim()
  }

  get lockedMessage(): string {
    return String(this.params.lockedMessage || 'The lock holds fast.').trim()
  }

  affordances(): Verb[] {
    return [{ id: 'open', label: 'Open {name}', rank: 11 }]
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Lock', value: `DC ${this.dc} (${this.skill})` }]
    if (this.keyItemId) rows.push({ label: 'Key', value: this.keyItemId })
    if (!this.breakable) rows.push({ label: 'Reinforced', value: 'Cannot be forced' })
    return rows
  }
}

registerComponent(Lockable)
