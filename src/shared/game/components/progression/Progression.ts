import { Component, createComponent, evaluate, registerComponent, roll, test, type ConditionDef, type GameEntity, type RulesetDef, type TooltipRow } from '../../core'
import { OnClassGained } from '../../signals/progression/OnClassGained'
import { OnClassLost } from '../../signals/progression/OnClassLost'
import { OnClassOffer } from '../../signals/progression/OnClassOffer'
import { OnLevelUp } from '../../signals/progression/OnLevelUp'
import { OnTraitGained } from '../../signals/progression/OnTraitGained'
import { OnTraitLost } from '../../signals/progression/OnTraitLost'
import { OnXpGained } from '../../signals/progression/OnXpGained'
import { OnStoryMoment } from '../../signals/story/OnStoryMoment'
import { ClassOfferPayload } from '../../signals/payloads/ClassOfferPayload'
import { ClassPayload } from '../../signals/payloads/ClassPayload'
import { LevelPayload } from '../../signals/payloads/LevelPayload'
import { XpPayload } from '../../signals/payloads/XpPayload'
import type { ClassTemplateDef } from '../../defs/classes'
import { DEFAULT_RULESET, RULESET } from '../../defs/ruleset'
import type { ClassHolder } from '../../interfaces/ClassHolder'
import type { SkillHolder } from '../../interfaces/SkillHolder'
import { explainConditions, makeConditionContext } from '../../rules/conditions'
import { Abilities } from '../Abilities'
import { Traits } from '../Traits'
import { CharacterClass } from './CharacterClass'
import { classDefOf, classDefsOf, clutchSignalsOf } from './classDefs'
import type { ClassGrantCost } from './classGrantCosts'
import { numberRecord } from './numberRecord'
import type { PendingClassUnlock } from './PendingClassUnlock'

/** The rules Progression reads from its ruleset, each of which it can override. */
type RuleName = keyof Pick<RulesetDef, 'xpToNext' | 'proficiencyBonus' | 'maxLevel'>

export interface GrantClassOptions {
  /** The class level to grant it at: default 1, any level (rewards up to it apply). */
  level?: number
  /** `free` (default) raises the character level with it; `spend` uses unspent levels. */
  cost?: ClassGrantCost
  bypassConditions?: boolean
  reason?: string
  flags?: Record<string, unknown>
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * Level, XP, classes and skill proficiency. One XP pool sets the character level, by the rules of a ruleset; levels
 * are spent on classes (automatically when there is one, as unspent levels to choose when there are several).
 */
export class Progression extends Component implements ClassHolder, SkillHolder {
  static readonly type: string = 'progression'
  static readonly LABEL: string = 'Progression'
  static readonly ICON: string = 'Sparkles'
  static readonly DESCRIPTION: string =
    'Level, XP, classes and skill proficiency, by the rules of a ruleset. XP raises the character level; each new level is spent on a class. Proficient checks add the proficiency bonus times their tier.'
  static readonly PARAMS = {
    level: { kind: 'number' as const, default: 1, min: 1, description: 'Character level.' },
    xp: { kind: 'number' as const, default: 0, min: 0, description: 'XP earned toward the next level.' },
    ruleset: { kind: 'template' as const, templateKind: RULESET, default: DEFAULT_RULESET, description: 'How it levels: XP per level, proficiency bonus and level cap.', section: 'Rules' },
    xpToNext: { kind: 'formula' as const, default: '', description: 'Blank uses the ruleset. XP needed from level to level + 1, as a formula of level or a game formula id.', section: 'Rules' },
    proficiencyBonus: { kind: 'formula' as const, default: '', description: 'Blank uses the ruleset. Proficiency bonus, as a formula of level or a game formula id.', section: 'Rules' },
    maxLevel: { kind: 'formula' as const, default: '', description: 'Blank uses the ruleset. XP stops raising the level here; grants can still go past it.', section: 'Rules' },
    proficient: { kind: 'values' as const, templateKind: 'check', default: {}, description: 'Proficiency tier per check: 0.5 half, 1 proficient, 2 expertise.', section: 'Skills' },
    bonuses: { kind: 'values' as const, templateKind: 'check', default: {}, description: 'Flat bonus per check.', section: 'Skills' }
  }

  pendingUnlocks: PendingClassUnlock[] = []
  offeredOnce: string[] = []

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'progression belongs on an entity'
  }

  // ── Rules ──

  get rulesetId(): string {
    return String(this.params.ruleset || DEFAULT_RULESET)
  }

  ruleset(): RulesetDef | null {
    return this.entity?.catalog.ruleset(this.rulesetId) ?? null
  }

  /** What defeating this thing is worth to this character, by its own ruleset; null when the ruleset sets nothing. */
  defeatXp(defeated: GameEntity, maxHealth: number): number | null {
    const source = this.ruleset()?.defeatXp?.trim()
    if (!source) return null
    const level = defeated.comp(Progression)?.level ?? 0
    return evaluate(this.entity?.catalog.formula(source) ?? source, {
      value: (n) => {
        if (n === 'level') return level
        if (n === 'maxHealth') return maxHealth
        const [who, stat] = n.split('.')
        return who === 'target' && stat ? (defeated.stat(stat) ?? undefined) : undefined
      }
    })
  }

  /** A rule at a level: the override when set (a formula or a game formula id), else the ruleset's; null when neither exists. */
  private rule(name: RuleName, level: number): number | null {
    const override = String(this.params[name] ?? '').trim()
    const source = override ? (this.entity?.catalog.formula(override) ?? override) : this.ruleset()?.[name]
    if (source === undefined || source === '') return null
    return evaluate(String(source), { value: (n) => (n === 'level' ? level : undefined) })
  }

  get maxLevel(): number {
    return Math.max(1, Math.floor(this.rule('maxLevel', this.level) ?? this.level))
  }

  atCap(): boolean {
    return this.level >= this.maxLevel
  }

  /** XP needed for the next level; 0 at the level cap or with no rule to say. */
  xpNeeded(): number {
    const need = this.atCap() ? null : this.rule('xpToNext', this.level)
    return need === null ? 0 : Math.max(1, Math.round(need))
  }

  proficiency(): number {
    return this.rule('proficiencyBonus', this.level) ?? 0
  }

  // ── Level & XP ──

  get level(): number {
    return Math.max(1, Math.floor(Number(this.params.level ?? 1)))
  }

  private set level(v: number) {
    this.params.level = Math.max(1, Math.floor(v))
  }

  get xp(): number {
    return Math.max(0, Math.floor(Number(this.params.xp ?? 0)))
  }

  private set xp(v: number) {
    this.params.xp = Math.max(0, Math.floor(v))
  }

  private get spent(): number {
    return this.held.reduce((n, c) => n + c.level, 0)
  }

  /** Levels gained but not yet spent on a class. Only a thing with classes has them. */
  get unspent(): number {
    return this.held.length ? Math.max(0, this.level - this.spent) : 0
  }

  private gainLevel(reason: string): void {
    this.level = this.level + 1
    const held = this.held
    if (held.length === 1) held[0].addLevels(1, reason)
  }

  grantXp(amount: number, reason = ''): { gained: number; levelsGained: number; level: number; xp: number } {
    const clean = Math.floor(amount)
    if (!Number.isFinite(clean) || clean <= 0) return { gained: 0, levelsGained: 0, level: this.level, xp: this.xp }
    const startLevel = this.level
    this.xp = this.xp + clean
    while (this.xpNeeded() > 0 && this.xp >= this.xpNeeded()) {
      this.xp = this.xp - this.xpNeeded()
      this.gainLevel(reason)
    }
    const levelsGained = this.level - startLevel
    this.entity?.emit(OnXpGained, XpPayload.of({ amount: clean, xp: this.xp, level: this.level, reason }))
    if (levelsGained > 0) this.entity?.emit(OnLevelUp, LevelPayload.of({ level: this.level, previous: startLevel, levelsGained, reason, unspent: this.unspent }))
    return { gained: clean, levelsGained, level: this.level, xp: this.xp }
  }

  /** Sets the character level. Raising it gains levels as XP would; it can't go below the levels spent on classes. */
  setLevel(nextLevel: number, reason = 'manual'): void {
    const prev = this.level
    const target = Math.max(1, Math.floor(nextLevel))
    if (target > prev) {
      for (let i = prev; i < target; i++) this.gainLevel(reason)
      this.entity?.emit(OnLevelUp, LevelPayload.of({ level: this.level, previous: prev, levelsGained: this.level - prev, reason, unspent: this.unspent }))
      return
    }
    this.level = Math.max(target, this.spent)
  }

  /**
   * Sets a held class to a level. Raising it: `spend` (default) uses unspent levels, `free` raises the character level
   * with it. Lowering it gives the levels back as unspent; rewards already granted stay.
   */
  levelClass(classId: string, target: number, opts: { cost?: ClassGrantCost; reason?: string } = {}): true | string {
    const cls = this.byId(classId)
    if (!cls) return `Doesn't have the ${classDefOf(this.entity, classId)?.label ?? classId} class.`
    const next = Math.max(1, Math.floor(target))
    const delta = next - cls.level
    if (delta <= 0) {
      cls.level = next
      this.refreshRestrictions()
      return true
    }
    const cost = opts.cost ?? 'spend'
    if (cost === 'spend' && this.unspent < delta) return `Has ${plural(this.unspent, 'unspent level')}, needs ${delta}.`
    if (cost === 'free') this.level = this.level + delta
    cls.addLevels(delta, opts.reason ?? 'level_choice')
    return true
  }

  // ── Classes ──

  get held(): CharacterClass[] {
    return this.comps.filter((c): c is CharacterClass => c instanceof CharacterClass)
  }

  byId(id: string): CharacterClass | null {
    return this.held.find((c) => c.id === id) ?? null
  }

  classLevel(id: string): number {
    return this.byId(id)?.level ?? 0
  }

  hasClass(id: string, opts: { minLevel?: number; activeOnly?: boolean } = {}): boolean {
    const cls = this.byId(id)
    if (!cls) return false
    if (opts.minLevel !== undefined && cls.level < opts.minLevel) return false
    if (opts.activeOnly && !cls.isActive()) return false
    return true
  }

  isClassActive(id: string): boolean {
    const cls = this.byId(id)
    return Boolean(cls && cls.isActive())
  }

  canUnlock(id: string, opts: { flags?: Record<string, unknown>; payload?: Record<string, unknown>; bypassConditions?: boolean } = {}): { ok: boolean; reasons: string[]; def: ClassTemplateDef | null } {
    const self = this.entity
    const def = classDefOf(self, id)
    if (!self || !def) return { ok: false, reasons: [`Unknown class "${id}"`], def: null }
    if (this.hasClass(id)) return { ok: false, reasons: [`Already has ${def.label}`], def }
    if (opts.bypassConditions) return { ok: true, reasons: [], def }
    const checks: ConditionDef[] = [...def.unlockWhen]
    if (def.parentClass && !checks.some((c) => c.type === 'class' && c.id === def.parentClass)) {
      checks.unshift({ type: 'class', id: def.parentClass, minLevel: 1, activeOnly: true })
    }
    if (!checks.length) return { ok: true, reasons: [], def }
    const res = explainConditions(checks, makeConditionContext(self, { flags: opts.flags, payload: opts.payload }))
    return { ok: res.passed, reasons: res.reasons, def }
  }

  /** Grants a class at any level. `free` raises the character level with it; `spend` uses unspent levels. */
  grantClass(id: string, opts: GrantClassOptions = {}): { ok: boolean; cls?: CharacterClass; reasons?: string[] } {
    const check = this.canUnlock(id, { bypassConditions: opts.bypassConditions, flags: opts.flags })
    if (!check.ok || !check.def) return { ok: false, reasons: check.reasons }
    const level = Math.max(1, Math.floor(opts.level ?? 1))
    const cost = opts.cost ?? 'free'
    if (cost === 'spend' && this.unspent < level) return { ok: false, reasons: [`Has ${plural(this.unspent, 'unspent level')}, needs ${level}.`] }
    const hadClasses = this.held.length > 0
    const cls = createComponent({ type: CharacterClass.type, id, level })
    if (!(cls instanceof CharacterClass) || !this.add(cls)) return { ok: false, reasons: [`Failed to add class "${id}"`] }
    if (cost === 'free') this.level = hadClasses ? this.level + level : Math.max(this.level, level)
    this.pendingUnlocks = this.pendingUnlocks.filter((p) => p.classId !== id)
    this.entity?.emit(OnClassGained, ClassPayload.of({ classId: id, label: cls.title, level: cls.level, cost, reason: opts.reason ?? '' }))
    this.refreshRestrictions(opts.flags)
    return { ok: true, cls }
  }

  /** Removes a class; its levels come back as unspent. */
  loseClass(id: string, reason = 'removed'): boolean {
    const self = this.entity
    const cls = this.byId(id)
    if (!self || !cls) return false
    const title = cls.title
    self.comp(Traits)?.stripClassTraits(id)
    self.comp(Abilities)?.stripClassAbilities(id)
    if (!this.remove(cls)) return false
    self.emit(OnClassLost, ClassPayload.of({ classId: id, label: title, reason }))
    this.refreshRestrictions()
    return true
  }

  acceptUnlock(classId: string, opts: Omit<GrantClassOptions, 'bypassConditions'> = {}): { ok: boolean; cls?: CharacterClass; reasons?: string[] } {
    this.pendingUnlocks = this.pendingUnlocks.filter((p) => p.classId !== classId)
    return this.grantClass(classId, { ...opts, bypassConditions: true, reason: opts.reason ?? 'clutch_accept' })
  }

  dismissUnlock(classId: string): boolean {
    const before = this.pendingUnlocks.length
    this.pendingUnlocks = this.pendingUnlocks.filter((p) => p.classId !== classId)
    return this.pendingUnlocks.length < before
  }

  refreshRestrictions(flags?: Record<string, unknown>): void {
    for (const cls of this.held) cls.checkRestrictionChange(flags)
  }

  // ── Skills ──

  bonuses(): Record<string, number> {
    return numberRecord(this.params.bonuses)
  }

  bonus(check: string): number {
    return this.bonuses()[check] ?? 0
  }

  setBonus(check: string, value: number): void {
    const key = check.trim()
    if (!key) return
    const next = this.bonuses()
    if (Number.isFinite(value) && value !== 0) next[key] = value
    else delete next[key]
    this.params.bonuses = next
  }

  addBonus(check: string, delta: number): number {
    const next = this.bonus(check) + (Number.isFinite(delta) ? delta : 0)
    this.setBonus(check, next)
    return next
  }

  /** The character's own proficiency tier in a check. */
  tier(check: string): number {
    return numberRecord(this.params.proficient)[check] ?? 0
  }

  setTier(check: string, tier: number): void {
    const key = check.trim()
    if (!key) return
    const next = numberRecord(this.params.proficient)
    if (Number.isFinite(tier) && tier > 0) next[key] = tier
    else delete next[key]
    this.params.proficient = next
  }

  raiseTier(check: string, tier: number): void {
    if (tier > this.tier(check)) this.setTier(check, tier)
  }

  /** The best tier from the character and its active classes. */
  tierOf(check: string): number {
    return Math.max(this.tier(check), ...this.held.map((c) => c.tierFor(check)))
  }

  override modifyStat(domain: string, key: string, value: number): number {
    const out = super.modifyStat(domain, key, value)
    if (domain !== 'check') return out
    return out + this.bonus(key) + this.tierOf(key) * this.proficiency()
  }

  /** Every check this piece adds to (flat bonus plus proficiency), with what it adds. */
  checkBonuses(): Record<string, number> {
    const ids = new Set([...Object.keys(this.bonuses()), ...Object.keys(numberRecord(this.params.proficient)), ...this.held.flatMap((c) => Object.keys(c.proficiencies))])
    const out: Record<string, number> = {}
    for (const id of ids) {
      const n = this.modifyStat('check', id, 0)
      if (n !== 0) out[id] = n
    }
    return out
  }

  /** Answers `level` and `proficiency`, so formulas read them as user.level and user.proficiency. */
  statValue(id: string): number | null {
    if (id === 'level') return this.level
    if (id === 'proficiency') return this.proficiency()
    return null
  }

  // ── Lifecycle ──

  onApplied(): void {
    super.onApplied()
    const self = this.entity
    if (!self) return
    for (const signal of [OnClassGained, OnClassLost, OnLevelUp, OnTraitGained, OnTraitLost]) this.bind(self, signal.id, () => this.refreshRestrictions(undefined))
    this.listen(self, OnStoryMoment, (payload) => this.refreshRestrictions(payload.flags))
    for (const signal of clutchSignalsOf(self)) {
      this.bind(self, signal, (payload) => this.evaluateClutchTriggers(signal, payload.toData()))
    }
  }

  /** Offers classes whose clutch triggers match; never grants one on its own. */
  private evaluateClutchTriggers(signal: string, payload: Record<string, unknown>): void {
    const self = this.entity
    if (!self) return
    const flags = payload.flags && typeof payload.flags === 'object' ? (payload.flags as Record<string, unknown>) : undefined
    for (const def of classDefsOf(self)) {
      if (this.hasClass(def.id)) continue
      if (this.pendingUnlocks.some((p) => p.classId === def.id)) continue
      const matching = def.clutchTriggers.filter((t) => t.signal === signal)
      if (!matching.length) continue
      if (!this.canUnlock(def.id, { flags, payload }).ok) continue
      for (const trigger of matching) {
        const triggerKey = `${def.id}:${trigger.signal}`
        if (trigger.oncePerCharacter && this.offeredOnce.includes(triggerKey)) continue
        const ctx = makeConditionContext(self, { payload, flags, seed: `${self.uid}:clutch:${def.id}:${signal}` })
        if (!(trigger.when ?? []).every((cond) => test(cond, ctx))) continue
        const chance = trigger.chance ?? 100
        if (chance < 100) {
          if (chance <= 0) continue
          const outcome = roll(`${self.uid}:clutch-roll:${triggerKey}`, Math.floor(Date.now() / 1000)) * 100
          if (outcome >= chance) continue
        }
        if (trigger.oncePerCharacter) this.offeredOnce.push(triggerKey)
        const offer: PendingClassUnlock = { classId: def.id, label: def.label, signal, prompt: trigger.prompt || `Unlock the ${def.label} class?`, triggeredAt: Date.now() }
        this.pendingUnlocks = [...this.pendingUnlocks, offer]
        self.emit(OnClassOffer, ClassOfferPayload.of({ ...offer }))
        break
      }
    }
  }

  override saveState(): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    if (this.pendingUnlocks.length) out.pendingUnlocks = this.pendingUnlocks
    if (this.offeredOnce.length) out.offeredOnce = [...this.offeredOnce]
    return out
  }

  override loadState(state: Record<string, unknown>): void {
    this.pendingUnlocks = Array.isArray(state.pendingUnlocks) ? (state.pendingUnlocks as PendingClassUnlock[]) : []
    this.offeredOnce = Array.isArray(state.offeredOnce) ? state.offeredOnce.map(String) : []
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Level', value: String(this.level) }]
    if (!this.ruleset()) rows.push({ label: 'Ruleset', value: `${this.rulesetId} (missing)` })
    rows.push(
      { label: 'XP', value: this.atCap() ? `${this.xp} (max level)` : `${this.xp} / ${this.xpNeeded()}` },
      { label: 'Proficiency', value: `+${this.proficiency()}` }
    )
    if (this.unspent) rows.push({ label: 'Unspent levels', value: String(this.unspent) })
    for (const c of this.held) rows.push({ label: c.title, value: c.isActive() ? `Lv ${c.level}` : `Lv ${c.level} (restricted)` })
    return rows
  }
}

registerComponent(Progression)
