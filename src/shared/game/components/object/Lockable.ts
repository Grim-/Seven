import { ITEM_TEMPLATES } from '../../templateKinds'
import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import type { Resettable } from '../../interfaces/Resettable'
import { Component, registerComponent, type Act, type GameEntity, type PerformContext, type PerformResult, type TooltipRow, type Verb } from '../../core'
import type { Lock, LockInfo } from '../../interfaces/Lock'
import { contest, rollCheck } from '../../rules/check'
import { ContainerPieceView } from '../../views/defs/ContainerPieceView'
import type { PieceView } from '../../views/PieceView'
import { Inventory } from '../Inventory'

/** How each way of getting past a lock goes: the lock's check it rolls and what it says. */
interface Attempt {
  check: (lock: Lockable) => string
  allowed: (lock: Lockable) => true | string
  passed: string
  failed: string
}

const ATTEMPTS: Record<string, Attempt> = {
  pick: {
    check: (lock) => lock.skill,
    allowed: () => true,
    passed: 'Picked {name}',
    failed: 'Lockpick slipped'
  },
  force: {
    check: (lock) => lock.forceCheck,
    allowed: (lock) => (lock.breakable ? true : '{name} is too reinforced to force open.'),
    passed: 'Forced {name} open',
    failed: 'Failed to force {name}'
  }
}

/** Locks what it is on (a chest, a door, a gate) until someone uses the key, picks it or forces it. It keeps whether it is locked. */
export class Lockable extends Component implements Lock, Resettable, ProvidesViews {
  static readonly type: string = 'lockable'
  static readonly LABEL: string = 'Lockable'
  static readonly ICON: string = 'Lock'
  static readonly DESCRIPTION: string =
    'Locks what it is on until it is unlocked with its key, picked with a check, or forced open with a check.'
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
      kind: 'template' as const,
      templateKind: 'check',
      default: 'sleight_of_hand',
      description: 'Check rolled to pick the lock.'
    },
    forceCheck: {
      kind: 'template' as const,
      templateKind: 'check',
      default: 'athletics',
      description: 'Check rolled to force the lock open.'
    },
    keyItemId: {
      kind: 'template' as const,
      templateKind: ITEM_TEMPLATES,
      default: '',
      description: 'Item that unlocks it.'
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
      description: 'Flag set once it is unlocked, so the look and collision of what it is on can change.'
    },
    lockedMessage: {
      kind: 'text' as const,
      default: 'The lock holds fast.',
      description: 'Narrative cue shown when attempting to open while locked.'
    }
  }

  /** Locked or not since it was last changed; null while it is still as authored. */
  lockedNow: boolean | null = null

  get dc(): number {
    const n = Number(this.params.dc)
    return Math.max(1, Math.min(40, Math.round(n)))
  }

  get skill(): string {
    return String(this.params.skill ?? '').trim()
  }

  get forceCheck(): string {
    return String(this.params.forceCheck ?? '').trim()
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
    return String(this.params.unlockedFlag ?? '').trim()
  }

  get lockedMessage(): string {
    return String(this.params.lockedMessage ?? '').trim()
  }

  private get name(): string {
    return this.entity?.named ?? ''
  }

  /** Locked or open as authored. */
  reset(): void {
    this.lockedNow = null
  }

  isLocked(): boolean {
    return this.lockedNow ?? this.params.locked !== false
  }

  lockInfo(actor: GameEntity): LockInfo {
    return { dc: this.dc, skill: this.skill, keyItemId: this.keyItemId, hasKey: this.keyOf(actor) !== null, breakable: this.breakable, lockedMessage: this.lockedMessage }
  }

  private keyOf(actor: GameEntity) {
    return this.keyItemId ? (actor.comp(Inventory)?.items.find((it) => it.id === this.keyItemId) ?? null) : null
  }

  get viewRank(): number {
    return 11
  }

  views(): PieceView[] {
    if (this.entity?.comp(Inventory)) return []
    return this.isLocked() ? [new ContainerPieceView(this)] : []
  }

  affordances(): Verb[] {
    if (!this.entity?.comp(Inventory) && !this.isLocked()) return []
    return [{ id: 'open', label: 'Open {name}', rank: 11 }]
  }

  acts(): Act[] {
    const locked = this.isLocked()
    return [
      { id: 'unlock', label: 'Unlock', available: locked },
      { id: 'lock', label: 'Lock', available: !locked }
    ]
  }

  perform(verb: string, ctx: PerformContext): PerformResult | null {
    if (verb === 'unlock') return this.unlock(ctx)
    if (verb === 'lock') return this.lock(ctx)
    return null
  }

  private setLocked(locked: boolean, ctx: PerformContext): void {
    this.lockedNow = locked
    if (this.unlockedFlag) ctx.setFlag(this.unlockedFlag, !locked)
  }

  private unlock(ctx: PerformContext): PerformResult {
    if (!this.isLocked()) return { ok: true, message: `${this.name} is not locked.` }
    if (ctx.actor === this.entity) {
      this.setLocked(false, ctx)
      return { ok: true, message: `${this.name} unlocks itself.` }
    }
    const method = String(ctx.args.method ?? 'key')
    if (method === 'key') return this.useKey(ctx)
    const attempt = ATTEMPTS[method]
    if (!attempt) return { ok: false, message: `There is no way to unlock by "${method}".` }
    const allowed = attempt.allowed(this)
    if (allowed !== true) return { ok: false, message: allowed.replace('{name}', this.name) }
    const checkId = attempt.check(this)
    const check = ctx.actor.catalog.check(checkId)
    if (!check) return { ok: false, message: `The check "${checkId}" for this lock is not defined.` }
    const roll = rollCheck(ctx.actor, check, ctx.rollDie)
    const passed = contest(roll, { dc: this.dc }).passed
    const shown = `(${check.label} ${roll.total} vs DC ${this.dc})`
    if (passed) this.setLocked(false, ctx)
    return { ok: passed, message: `${(passed ? attempt.passed : attempt.failed).replace('{name}', this.name)} ${shown}${passed ? '!' : '.'}` }
  }

  private useKey(ctx: PerformContext): PerformResult {
    const key = this.keyOf(ctx.actor)
    if (!key) return { ok: false, message: 'You do not have the matching key.' }
    const label = String(key.params.label || key.id)
    if (this.consumeKey) ctx.actor.comp(Inventory)?.take(key, 1)
    this.setLocked(false, ctx)
    return { ok: true, message: `Unlocked ${this.name} with ${label}.` }
  }

  private lock(ctx: PerformContext): PerformResult {
    if (this.isLocked()) return { ok: true, message: `${this.name} is already locked.` }
    if (this.keyItemId && ctx.actor !== this.entity && !this.keyOf(ctx.actor)) return { ok: false, message: 'You need the key to lock it.' }
    this.setLocked(true, ctx)
    return { ok: true, message: `Locked ${this.name}.` }
  }

  protected saveState(): Record<string, unknown> {
    return this.lockedNow === null ? {} : { locked: this.lockedNow }
  }

  protected loadState(state: Record<string, unknown>): void {
    this.lockedNow = typeof state.locked === 'boolean' ? state.locked : null
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Lock', value: `DC ${this.dc} (${this.skill})` }]
    if (this.keyItemId) rows.push({ label: 'Key', value: this.keyItemId })
    if (!this.breakable) rows.push({ label: 'Reinforced', value: 'Cannot be forced' })
    return rows
  }
}

registerComponent(Lockable)
