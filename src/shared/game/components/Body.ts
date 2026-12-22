import { evaluate, GameEntity, registerComponent, type Catalog, type Component, type EntityRecord, type SignalContext, type TooltipRow } from '../core'
import { Resource } from './Resource'
import type { Mendable } from '../interfaces/Mendable'
import type { Restorable } from '../interfaces/Restorable'
import { OnBeforeDeath } from '../signals/body/OnBeforeDeath'
import { OnDamageDealt } from '../signals/body/OnDamageDealt'
import { OnDeath } from '../signals/body/OnDeath'
import { OnHealed } from '../signals/body/OnHealed'
import { OnHealthLost } from '../signals/body/OnHealthLost'
import { OnHurt } from '../signals/body/OnHurt'
import { OnRevived } from '../signals/body/OnRevived'
import { BeforeDeathPayload } from '../signals/payloads/BeforeDeathPayload'
import { DamageDealtPayload } from '../signals/payloads/DamageDealtPayload'
import { DamagePayload } from '../signals/payloads/DamagePayload'
import { DeathPayload } from '../signals/payloads/DeathPayload'
import { HealPayload } from '../signals/payloads/HealPayload'
import { RevivePayload } from '../signals/payloads/RevivePayload'

export interface Hit {
  type: string
  cause: string
  source: GameEntity | null
  continuous?: boolean
}

/** At zero the remains stay where they fell; these say what others may do with them. */
export interface ResolvedRemains {
  lootable: boolean
  revivable: boolean
}

/**
 * Anything physical: its stats and resists, its health pool, and what happens at zero.
 * One damage path for characters, creatures and objects alike. At zero nothing is removed: it stays where it fell.
 */
export class Body extends Resource implements Mendable, Restorable {
  static readonly type: string = 'body'
  static readonly LABEL: string = 'Body'
  static readonly ICON: string = 'Heart'
  static readonly DESCRIPTION: string =
    'Anything physical: its stats and resists, its health, and what happens at zero (it dies or breaks and stays where it fell, lootable and revivable if allowed). Damage goes through the damage formula in data, using the damage type and the resist stat.'
  static readonly PARAMS = {
    ...Resource.PARAMS,
    stat: { ...Resource.PARAMS.stat, default: 'health', description: 'The stat that is its health: its maximum and what refills it.' },
    base: { kind: 'values' as const, templateKind: 'stat', default: {}, description: 'Base value per stat or resist. Missing ones use the stat default.' },
    downFlag: { kind: 'storyFlag' as const, default: '', description: 'State flag set at zero, cleared when revived or repaired (for example broken, which can swap its picture and collision).', section: 'At zero' },
    downMessage: { kind: 'text' as const, default: '', description: 'Narration when it reaches zero (for example: It splinters apart!).', section: 'At zero' },
    lootable: { kind: 'flag' as const, default: true, description: 'Its remains can be looted.', section: 'At zero' },
    revivable: { kind: 'flag' as const, default: true, description: 'Revive and Repair can bring it back.', section: 'At zero' }
  }

  private base: Record<string, number> = { ...(this.params.base as Record<string, number>) }
  private dead = false
  private cause: string | null = null

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'a body belongs on an entity'
  }

  value(id: string): number {
    const entity = this.entity
    const def = entity?.catalog.stat(id)
    if (!entity || !def) return this.base[id] ?? 0
    const start = this.base[id] ?? def.default
    const value = entity.modifyStatLate(def.domain, id, entity.modifyStat(def.domain, id, start))
    return Math.min(def.max, Math.max(def.min, value))
  }

  /** Answers for game stats and anything in its base values; other ids (level, proficiency) belong to other pieces. */
  statValue(id: string): number | null {
    return this.entity?.catalog.stat(id) || id in this.base ? this.value(id) : null
  }

  baseValue(id: string): number {
    return this.base[id] ?? this.entity?.catalog.stat(id)?.default ?? 0
  }

  setBase(id: string, value: number): void {
    this.base[id] = value
  }

  get isDead(): boolean {
    return this.dead
  }

  get downFlag(): string {
    return String(this.params.downFlag || '').trim()
  }

  get downMessage(): string {
    return String(this.params.downMessage || '').trim()
  }

  remainsRules(): ResolvedRemains {
    return { lootable: this.params.lootable !== false, revivable: this.params.revivable !== false }
  }

  resolve(amount: number, hit: Hit): number {
    const entity = this.entity
    const type = entity?.catalog.damageType(hit.type)
    const formula = entity?.catalog.formula('damage')
    const resolved =
      !entity || !type || !formula
        ? amount
        : (() => {
            const resist = entity.stat(type.resistedBy) ?? 0
            const scale = type.scalesWith ? (hit.source?.stat(type.scalesWith) ?? 0) : 0
            const vars: Record<string, number> = { power: amount, resist, scalestat: scale, floor: hit.continuous ? 0 : 1 }
            return Math.max(0, evaluate(formula, { value: (name) => vars[name] }))
          })()
    return Math.max(0, entity ? entity.modifyIncomingDamage(resolved, hit) : resolved)
  }

  /** Takes a hit. The context is the run it happens in, so whatever reacts can act on the world. */
  damage(amount: number, hit: Hit, context: SignalContext = {}): number {
    const entity = this.entity
    if (this.dead || !entity) return 0
    const before = this.get()
    const resolved = this.resolve(amount, hit)
    this.set(before - resolved)
    const dealt = before - this.get()
    if (dealt > 0) {
      const said = { amount: dealt, type: hit.type, cause: hit.cause, source: hit.source?.uid ?? null }
      entity.emit(OnHealthLost, DamagePayload.of(said), context)
      entity.emit(OnHurt, DamagePayload.of(said), context)
      hit.source?.emit(OnDamageDealt, DamageDealtPayload.of({ ...said, target: entity.uid }), context)
    }
    if (this.get() <= 0) this.kill(hit.cause, hit.source, Math.max(0, resolved - before), context)
    return dealt
  }

  set(value: number): number {
    const delta = super.set(value)
    if (this.dead && this.get() > 0) {
      this.dead = false
      this.cause = null
    }
    return delta
  }

  heal(amount: number, cause: string): number {
    const entity = this.entity
    if (this.dead || !entity) return 0
    const done = this.change(amount)
    if (done > 0) entity.emit(OnHealed, HealPayload.of({ amount: done, cause }))
    return done
  }

  kill(cause: string | null, source: GameEntity | null = null, overflow = 0, context: SignalContext = {}): void {
    if (this.dead) return
    const entity = this.entity
    const said = { cause, source: source?.uid ?? null }
    entity?.emit(OnBeforeDeath, BeforeDeathPayload.of({ ...said, overflow }), context)
    if (this.dead || this.get() > 0 || (entity && this.entity !== entity)) return
    this.dead = true
    this.cause = cause
    this.set(0)
    this.entity?.emit(OnDeath, DeathPayload.of(said), context)
  }

  revive(fraction: number, cause: string | null = null): void {
    if (!this.dead && this.get() > 0) return
    this.dead = false
    this.cause = null
    this.set(Math.max(1, this.max() * fraction))
    this.entity?.emit(OnRevived, RevivePayload.of({ fraction, cause }))
  }

  health(): { now: number; max: number } {
    return { now: this.get(), max: this.max() }
  }

  mend(amount: number, cause: string): number {
    return this.heal(amount, cause)
  }

  isFallen(): boolean {
    return this.dead || this.get() <= 0
  }

  canRestore(): boolean {
    return this.isFallen() && this.remainsRules().revivable
  }

  restore(fraction: number, cause: string): boolean {
    if (!this.canRestore()) return false
    this.revive(fraction, cause)
    return true
  }

  tickSim(seconds: number): void {
    if (this.dead) return
    super.tickSim(seconds)
  }

  refillable(): boolean {
    return !this.dead
  }

  /** Back to full health and standing; its stats stay as they are. */
  reset(): void {
    super.reset()
    this.dead = false
    this.cause = null
  }

  protected saveState(): Record<string, unknown> {
    return { ...super.saveState(), base: { ...this.base }, dead: this.dead, cause: this.cause }
  }

  protected loadState(state: Record<string, unknown>): void {
    super.loadState(state)
    if (state.base && typeof state.base === 'object') this.base = { ...(state.base as Record<string, number>) }
    this.dead = state.dead === true
    this.cause = typeof state.cause === 'string' ? state.cause : null
  }

  tooltipRows(): TooltipRow[] {
    const catalog = this.entity?.catalog
    const rows = super.tooltipRows()
    if (this.dead) rows.push({ label: 'State', value: this.downFlag || 'down' })
    if (!catalog) return rows
    return [
      ...rows,
      ...catalog
        .stats()
        .filter((def) => def.id !== this.stat)
        .map((def) => ({ label: def.label, value: String(Math.round(this.value(def.id) * 100) / 100) }))
    ]
  }
}

registerComponent(Body)

/** The remains rules of an actor record: its Body's, or the defaults when it has none. */
export function remainsOf(record: EntityRecord | null | undefined, catalog: Catalog | null | undefined): ResolvedRemains {
  const body = record && catalog ? GameEntity.fromRecord(record, catalog).comp(Body) : null
  return body ? body.remainsRules() : { lootable: true, revivable: true }
}
