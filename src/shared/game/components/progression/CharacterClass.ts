import { Component, createComponent, registerComponent, type ComponentDef, type ConditionDef, type GameEntity, type TooltipRow } from '../../core'
import { OnClassRestricted } from '../../signals/progression/OnClassRestricted'
import { OnLevelUp } from '../../signals/progression/OnLevelUp'
import { ClassRestrictedPayload } from '../../signals/payloads/ClassRestrictedPayload'
import { LevelPayload } from '../../signals/payloads/LevelPayload'
import type { ClassReward, ClassTemplateDef } from '../../defs/classes'
import { isClassHolder } from '../../interfaces/ClassHolder'
import { isSkillHolder } from '../../interfaces/SkillHolder'
import { isTaggable } from '../../interfaces/Taggable'
import type { TagSource } from '../../interfaces/TagSource'
import { explainConditions, makeConditionContext } from '../../rules/conditions'
import { ABILITY_TEMPLATES, CLASS_TEMPLATES, TRAIT_TEMPLATES } from '../../templateKinds'
import { Abilities, Ability } from '../Abilities'
import { Body } from '../Body'
import { Tags } from '../Tags'
import { Traits } from '../Traits'
import { classDefOf } from './classDefs'
import { numberRecord } from './numberRecord'

/** One class a character holds, at a level. Levels are spent on it from Progression; its rewards apply per level. */
export class CharacterClass extends Component implements TagSource {
  static readonly type: string = 'character_class'
  static readonly LABEL: string = 'Class'
  static readonly ICON: string = 'Award'
  static readonly DESCRIPTION: string = 'A class held by a character, at a level. Each level reached applies that level’s rewards.'
  static readonly PARAMS = {
    id: { kind: 'template' as const, templateKind: CLASS_TEMPLATES, default: '', description: 'Class template id.' },
    level: { kind: 'number' as const, default: 1, min: 1, description: 'Levels spent on this class.' }
  }

  grantedLevels: number[] = []
  statBonuses: Record<string, number> = {}
  skillBonuses: Record<string, number> = {}
  proficiencies: Record<string, number> = {}
  scopedTags: string[] = []
  private lastActive: boolean | null = null

  canApply(host: Component | GameEntity): true | string {
    return isClassHolder(host) ? true : 'a class belongs in Progression'
  }

  get id(): string {
    return String(this.params.id || '')
  }

  get level(): number {
    return Math.max(1, Math.floor(Number(this.params.level ?? 1)))
  }

  set level(v: number) {
    this.params.level = Math.max(1, Math.floor(v))
  }

  def(): ClassTemplateDef | null {
    return classDefOf(this.entity, this.id)
  }

  get title(): string {
    return this.def()?.label ?? this.id
  }

  restrictionReasons(flags?: Record<string, unknown>): string[] {
    const self = this.entity
    const def = this.def()
    if (!self || !def) return []
    const checks: ConditionDef[] = [...def.activeWhen]
    if (def.parentClass && !checks.some((c) => c.type === 'class' && c.id === def.parentClass)) {
      checks.unshift({ type: 'class', id: def.parentClass, activeOnly: true })
    }
    if (!checks.length) return []
    return explainConditions(checks, makeConditionContext(self, { flags })).reasons
  }

  isActive(flags?: Record<string, unknown>): boolean {
    return this.restrictionReasons(flags).length === 0
  }

  checkRestrictionChange(flags?: Record<string, unknown>): boolean {
    const active = this.isActive(flags)
    if (this.lastActive !== null && this.lastActive !== active) {
      this.entity?.emit(OnClassRestricted, ClassRestrictedPayload.of({
        classId: this.id,
        label: this.title,
        restricted: !active,
        reasons: active ? [] : this.restrictionReasons(flags)
      }))
    }
    this.lastActive = active
    return active
  }

  grantedTags(): string[] {
    if (!this.isActive()) return []
    const base = this.def()?.tags ?? []
    return [...new Set([...base, ...this.scopedTags])]
  }

  /** The proficiency tier this class gives a check while active (0 when none). */
  tierFor(check: string): number {
    return this.isActive() ? (this.proficiencies[check] ?? 0) : 0
  }

  override modifyStat(domain: string, key: string, value: number): number {
    if (!this.isActive()) return value
    if (domain === 'check') return value + (this.skillBonuses[key] ?? 0)
    return value + (this.statBonuses[key] ?? 0)
  }

  /** Spends levels on this class and applies every reward reached. */
  addLevels(count: number, reason = ''): ClassReward[] {
    const prev = this.level
    this.level = prev + Math.max(0, Math.floor(count))
    const applied = this.syncMilestones()
    const levelsGained = this.level - prev
    if (levelsGained > 0 || applied.length > 0) {
      this.entity?.emit(OnLevelUp, LevelPayload.of({
        classId: this.id,
        label: this.title,
        level: this.level,
        previous: prev,
        levelsGained,
        reason,
        rewards: applied.map((r) => r.summary || `Lv ${r.level}`)
      }))
    }
    return applied
  }

  syncMilestones(): ClassReward[] {
    const self = this.entity
    const def = this.def()
    if (!self || !def) return []
    const newlyApplied: ClassReward[] = []
    for (const reward of def.rewards) {
      const lv = Math.max(1, Math.floor(Number(reward.level ?? 1)))
      if (lv > this.level || this.grantedLevels.includes(lv)) continue
      this.grantedLevels.push(lv)
      this.applyReward(self, reward)
      newlyApplied.push(reward)
    }
    return newlyApplied
  }

  private applyReward(self: GameEntity, reward: ClassReward): void {
    const permanent = Boolean(reward.permanent)
    const skills = isSkillHolder(this.parent) ? this.parent : null
    if (reward.stats) {
      const body = self.comp(Body)
      for (const [stat, delta] of Object.entries(numberRecord(reward.stats))) {
        if (permanent && body) body.setBase(stat, body.baseValue(stat) + delta)
        else this.statBonuses[stat] = (this.statBonuses[stat] ?? 0) + delta
      }
    }
    if (reward.skills) {
      for (const [check, delta] of Object.entries(numberRecord(reward.skills))) {
        if (permanent && skills) skills.addBonus(check, delta)
        else this.skillBonuses[check] = (this.skillBonuses[check] ?? 0) + delta
      }
    }
    if (reward.proficiencies) {
      for (const [check, tier] of Object.entries(numberRecord(reward.proficiencies))) {
        if (permanent && skills) skills.raiseTier(check, tier)
        else this.proficiencies[check] = Math.max(this.proficiencies[check] ?? 0, tier)
      }
    }
    if (reward.tags?.length) {
      if (permanent) {
        const taggable = self.comps.find(isTaggable) ?? self.ensure(Tags)
        for (const tag of reward.tags) taggable.addTag(tag)
      } else {
        this.scopedTags = [...new Set([...this.scopedTags, ...reward.tags])]
      }
    }
    if (reward.traits?.length) {
      const traits = self.ensure(Traits)
      for (const traitId of reward.traits) {
        const tpl = self.catalog.template(TRAIT_TEMPLATES, traitId)
        const def: ComponentDef = tpl ? { ...tpl, id: traitId, type: 'trait' } : { type: 'trait', id: traitId }
        traits.grant(def, { sourceClass: this.id, permanent })
      }
    }
    if (reward.abilities?.length) {
      const abilities = self.ensure(Abilities)
      for (const abilityId of reward.abilities) {
        const already = abilities.find(abilityId)
        if (already) {
          if (permanent) already.params.permanent = true
          continue
        }
        const tpl = self.catalog.template(ABILITY_TEMPLATES, abilityId)
        const def: ComponentDef = tpl
          ? { ...tpl, id: abilityId, type: Ability.type, sourceClass: this.id, permanent }
          : { type: Ability.type, id: abilityId, label: abilityId, sourceClass: this.id, permanent }
        const made = createComponent(def)
        if (made instanceof Ability) abilities.add(made)
      }
    }
  }

  onApplied(): void {
    super.onApplied()
    this.syncMilestones()
    this.lastActive = this.isActive()
  }

  override saveState(): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    if (this.grantedLevels.length) out.grantedLevels = [...this.grantedLevels]
    if (Object.keys(this.statBonuses).length) out.statBonuses = { ...this.statBonuses }
    if (Object.keys(this.skillBonuses).length) out.skillBonuses = { ...this.skillBonuses }
    if (Object.keys(this.proficiencies).length) out.proficiencies = { ...this.proficiencies }
    if (this.scopedTags.length) out.scopedTags = [...this.scopedTags]
    return out
  }

  override loadState(state: Record<string, unknown>): void {
    this.grantedLevels = Array.isArray(state.grantedLevels) ? state.grantedLevels.map(Number).filter(Number.isFinite) : []
    this.statBonuses = numberRecord(state.statBonuses)
    this.skillBonuses = numberRecord(state.skillBonuses)
    this.proficiencies = numberRecord(state.proficiencies)
    this.scopedTags = Array.isArray(state.scopedTags) ? state.scopedTags.map(String) : []
  }

  tooltipRows(): TooltipRow[] {
    const reasons = this.restrictionReasons()
    return [{ label: 'Level', value: String(this.level) }, ...(reasons.length ? [{ label: 'Restricted', value: reasons.join('; ') }] : [])]
  }
}

registerComponent(CharacterClass)
