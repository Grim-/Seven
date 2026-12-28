import { TRAIT_TEMPLATES } from '../templateKinds'
import type { Resettable } from '../interfaces/Resettable'
import { Component, registerComponent, signalLabel, test, type ConditionDef, type GameEntity, type TooltipRow } from '../core'
import { isClassHolder } from '../interfaces/ClassHolder'
import { isInvertible } from '../interfaces/Invertible'
import type { ReactionHost } from '../interfaces/ReactionHost'
import type { Reversal } from '../interfaces/Reversal'
import type { Reversible } from '../interfaces/Reversible'
import type { PassiveHost } from './Buffs'
import type { Hit } from './Body'
import { Reaction } from './Reaction'
import { Traits } from './Traits'
import { OnTraitLost } from '../signals/progression/OnTraitLost'
import { TraitPayload } from '../signals/payloads/TraitPayload'

function isOwnerClassActive(entity: GameEntity | null, sourceClass: string, permanent: boolean): boolean {
  if (!sourceClass || permanent || !entity) return true
  const classes = entity.comps.find(isClassHolder)
  if (!classes) return false
  return classes.isClassActive(sourceClass)
}

/** Something a creature or thing is: passive parts that hold while it's active, and any number of reactions to what happens to it. */
export class Trait extends Component implements PassiveHost, Reversible, ReactionHost, Resettable {
  static readonly type: string = 'trait'
  static readonly LABEL: string = 'Trait'
  static readonly ICON: string = 'Sparkles'
  static readonly AUTHORING = 'trait' as const
  static readonly DESCRIPTION: string = 'Something it is: passive parts, and reactions that each answer a signal with their own conditions and effects.'
  static readonly PARAMS = {
    id: { kind: 'template' as const, templateKind: TRAIT_TEMPLATES, default: '', description: 'Which trait this is.' },
    label: { kind: 'text' as const, default: '', description: 'Display name shown on sheets.' },
    image: { kind: 'image' as const, default: '', description: 'Picture or icon artwork for this trait.', section: 'Appearance' },
    description: { kind: 'text' as const, default: '', description: 'Short summary of what this trait does.' },
    activeWhen: { kind: 'conditions' as const, default: [], description: 'Ongoing conditions for this trait and its parts to stay active.', section: 'Conditions' },
    maxUses: { kind: 'number' as const, default: 0, min: 0, description: 'Most times its reactions can react, all counted together (0 = unlimited).' },
    consume: { kind: 'choice' as const, default: 'none', choices: ['none', 'exhaust', 'remove'], description: 'What happens once it reacts: nothing, it goes inactive, or it is removed.' },
    potency: { kind: 'number' as const, default: 1, description: 'Strength passed to passive buff pieces inside this trait.' },
    tags: { kind: 'list' as const, default: [], description: 'Keyword tags granted while this trait is active.' },
    sourceClass: { kind: 'template' as const, templateKind: 'game_class', default: '', description: 'Class id that granted this trait, if any.' },
    permanent: { kind: 'flag' as const, default: false, description: 'Keep this trait even if its granting class is lost.' },
    exclusiveGroup: { kind: 'text' as const, default: '', description: 'Only one trait of this group at a time: gaining one replaces the other.' },
    grantedBy: { kind: 'text' as const, default: '', description: 'Id of the item, ability or trait that granted this.', more: true },
    grantedByLabel: { kind: 'text' as const, default: '', description: 'Name of what granted this, shown on the sheet.', more: true }
  }

  uses = 0
  exhausted = false
  key: string | null = null

  get id(): string {
    return String(this.params.id)
  }

  get strength(): number {
    return this.isActive() ? Number(this.params.potency ?? 1) : 0
  }

  get title(): string {
    return String(this.params.label || this.id)
  }

  get sourceClass(): string {
    return String(this.params.sourceClass || '')
  }

  get isPermanent(): boolean {
    return Boolean(this.params.permanent)
  }

  get exclusiveGroup(): string {
    return String(this.params.exclusiveGroup || '').trim()
  }

  get grantedBy(): string {
    return String(this.params.grantedBy || '')
  }

  get sourceLabel(): string {
    const by = String(this.params.grantedByLabel || this.params.grantedBy || '')
    if (by) return `granted by ${by}`
    return this.sourceClass ? `class: ${this.sourceClass}` : ''
  }

  get reactions(): Reaction[] {
    return this.comps.filter((c): c is Reaction => c instanceof Reaction)
  }

  /** The signals its reactions answer; empty for a purely passive trait. */
  triggers(): string[] {
    return [...new Set(this.reactions.map((r) => r.signal).filter(Boolean))]
  }

  /** What it reacts to, in words (`On Hurt, On Cast`); empty for a purely passive trait. */
  reactsTo(): string {
    return this.triggers().map(signalLabel).join(', ')
  }

  /** Seconds until its slowest reaction can react again. */
  get cooldownLeft(): number {
    return Math.max(0, ...this.reactions.map((r) => r.cooldownLeft))
  }

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Traits ? true : 'a trait belongs in Traits'
  }

  isActive(): boolean {
    if (this.exhausted) return false
    const self = this.entity
    if (!self) return true
    if (!isOwnerClassActive(self, this.sourceClass, this.isPermanent)) return false
    const activeWhen = (this.params.activeWhen as ConditionDef[]) ?? []
    if (!activeWhen.length) return true
    const ctx = {
      self,
      payload: {},
      seed: `${self.uid}:${this.id}`,
      scope: self.scope ?? undefined,
      stat: (who: GameEntity, statId: string) => who.stat(statId) ?? 0
    }
    return activeWhen.every((cond) => test(cond, ctx))
  }

  mayReact(): boolean {
    const maxUses = Number(this.params.maxUses ?? 0)
    return this.isActive() && (maxUses <= 0 || this.uses < maxUses)
  }

  /** Counted before the effects run, so a chain of reactions can't re-enter past its limit. */
  reacting(): void {
    this.uses += 1
    const maxUses = Number(this.params.maxUses ?? 0)
    const consume = String(this.params.consume || 'none')
    if (consume === 'exhaust' || (consume === 'none' && maxUses > 0 && this.uses >= maxUses)) this.exhausted = true
  }

  reacted(): void {
    if (String(this.params.consume) === 'remove') this.removeSelfFromOwner('consumed')
  }

  grantedTags(): string[] {
    if (!this.isActive()) return []
    return ((this.params.tags as string[]) ?? []).map((t) => String(t).trim()).filter(Boolean)
  }

  override modifyStat(domain: string, key: string, value: number): number {
    if (!this.isActive()) return value
    return super.modifyStat(domain, key, value)
  }

  override modifyStatLate(domain: string, key: string, value: number): number {
    if (!this.isActive()) return value
    return super.modifyStatLate(domain, key, value)
  }

  override modifyIncomingDamage(amount: number, hit: Hit): number {
    if (!this.isActive()) return amount
    return super.modifyIncomingDamage(amount, hit)
  }

  override isInvisible(): boolean {
    if (!this.isActive()) return false
    return super.isInvisible()
  }

  /** What its reactions set on its own holder and how to take it back. Effects aimed elsewhere are not its holder's to undo. */
  reversals(): Reversal[] {
    return this.reactions.flatMap((reaction) => {
      const aimsAtSelf = String(reaction.params.target || 'self') === 'self'
      const onHolder = (piece: Component): boolean => piece.params.who === 'caster' || aimsAtSelf
      return reaction.comps.filter(isInvertible).filter(onHolder).flatMap((piece) => {
        const inverse = piece.inverse()
        return inverse ? [{ id: `${this.id}:${piece.uid}`, label: inverse.label, reason: `Set by ${this.title}`, undo: [inverse.undo] }] : []
      })
    })
  }

  removeSelfFromOwner(reason = 'removed'): void {
    const self = this.entity
    const parent = this.parent
    if (parent instanceof Traits) parent.removeTrait(this, reason)
    else if ((parent ?? self)?.remove(this)) self?.emit(OnTraitLost, TraitPayload.of({ trait: this.id, label: this.title, reason }))
  }

  /** Its uses and cooldowns back to how they started. */
  reset(): void {
    this.resetUsage()
  }

  resetUsage(): void {
    this.exhausted = false
    this.uses = 0
    for (const reaction of this.reactions) reaction.resetUsage()
  }

  protected override saveState(): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    if (this.uses > 0) out.uses = this.uses
    if (this.exhausted) out.exhausted = true
    if (this.key) out.key = this.key
    return out
  }

  protected override loadState(state: Record<string, unknown>): void {
    this.uses = Number(state.uses) || 0
    if (typeof state.exhausted === 'boolean') this.exhausted = state.exhausted
    if (typeof state.key === 'string') this.key = state.key
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = []
    const cooling = this.cooldownLeft
    if (!this.isActive()) rows.push({ label: 'State', value: this.exhausted ? 'exhausted' : 'inactive' })
    else if (cooling > 0) rows.push({ label: 'State', value: `cooldown (${Math.ceil(cooling)}s)` })
    const triggers = this.triggers()
    if (triggers.length) rows.push({ label: 'Reacts to', value: this.reactsTo() })
    if (this.params.grantedBy) rows.push({ label: 'Granted by', value: String(this.params.grantedByLabel || this.params.grantedBy) })
    return rows
  }
}

registerComponent(Trait)
