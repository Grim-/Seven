import { registerComponent, roll, signalLabel, test, type Component, type ConditionDef, type GameEntity, type SignalContext, type SignalPayload, type TooltipRow, type Act } from '../core'
import { isReactionHost } from '../interfaces/ReactionHost'
import { Action, MAX_CHAIN_DEPTH, type EffectLane } from './Action'

const TARGETS: Record<string, (self: GameEntity, source: GameEntity | null, triggerTarget: GameEntity | null) => GameEntity> = {
  self: (self) => self,
  source: (self, source) => source ?? self,
  triggerTarget: (self, _source, triggerTarget) => triggerTarget ?? self
}

/** One thing a trait or buff reacts to: a signal on its holder, the conditions it must meet, and the effects it runs. */
export class Reaction extends Action {
  static readonly type: string = 'reaction'
  static readonly LABEL: string = 'Reaction'
  static readonly ICON: string = 'Radio'
  static readonly DESCRIPTION: string = 'Runs its effects when its holder gets a signal and the conditions hold, e.g. burn on fire damage, or hum when a spell is cast.'
  static readonly PARAMS = {
    id: { kind: 'text' as const, default: '', description: 'Name of this reaction.' },
    signal: { kind: 'signal' as const, default: 'OnHurt', description: 'Signal on the holder that starts it.' },
    when: { kind: 'conditions' as const, default: [], description: 'Conditions that must all hold. Fields of the signal are checked with `is`.' },
    target: { kind: 'choice' as const, default: 'self', choices: ['self', 'source', 'triggerTarget'], description: 'Who its effects act on.' },
    chance: { kind: 'number' as const, default: 100, min: 0, max: 100, description: 'Percent chance (0–100) to react when the signal arrives.' },
    cooldown: { kind: 'number' as const, default: 0, min: 0, description: 'Seconds before it can react again.' },
    usesReaction: { kind: 'flag' as const, default: false, description: 'Requires and spends the holder\'s per-round combat reaction.' }
  }
  static readonly LANES: EffectLane[] = [{ event: 'OnUse', label: 'When it reacts' }]

  cooldownLeft = 0

  get signal(): string {
    return String(this.params.signal || '').trim()
  }

  canApply(host: GameEntity | Component): true | string {
    return isReactionHost(host) ? true : 'a reaction belongs in a trait or buff'
  }

  acts(): Act[] {
    return this.signal ? [{ id: this.signal, label: String(this.params.id || this.signal), available: true }] : []
  }

  onApplied(): void {
    super.onApplied()
    const self = this.entity
    if (self && this.signal) this.bind(self, this.signal, (payload, context) => this.react(payload, context))
  }

  private react(trigger: SignalPayload, context: SignalContext): void {
    const self = this.entity
    const host = this.parent
    if (!self || !isReactionHost(host) || !host.mayReact() || this.cooldownLeft > 0) return
    const chainDepth = context.chainDepth ?? 0
    if (chainDepth >= MAX_CHAIN_DEPTH) return
    const payload = trigger.toData()
    const seed = `${self.uid}:${this.id || this.signal}`
    const holds = (this.params.when as ConditionDef[]).every((def) => test(def, { self, payload, seed: `${seed}:${this.uses}`, stat: (who, id) => who.stat(id) ?? 0 }))
    if (!holds) return
    const chance = Number(this.params.chance ?? 100)
    if (chance < 100 && (chance <= 0 || roll(`${seed}:chance`, this.uses) * 100 >= chance)) return
    if (this.params.usesReaction === true && self.world?.tryReaction && !self.world.tryReaction(self.uid)) return
    const source = typeof payload.source === 'string' ? (self.world?.find(payload.source) ?? null) : null
    const triggerTarget = typeof payload.target === 'string' ? (self.world?.find(payload.target) ?? null) : null
    const target = (TARGETS[String(this.params.target)] ?? TARGETS.self)(self, source, triggerTarget)
    this.cooldownLeft = Number(this.params.cooldown ?? 0)
    host.reacting()
    this.fire('OnUse', { ...context, user: self, target, at: null, distance: 0, chainDepth }, trigger)
    host.reacted()
  }

  resetUsage(): void {
    this.cooldownLeft = 0
    this.uses = 0
  }

  tickSim(seconds: number): void {
    super.tickSim(seconds)
    if (this.cooldownLeft > 0) this.cooldownLeft = Math.max(0, this.cooldownLeft - seconds)
  }

  override saveState(): Record<string, unknown> {
    return { ...super.saveState(), ...(this.cooldownLeft > 0 ? { cooldownLeft: this.cooldownLeft } : {}) }
  }

  override loadState(state: Record<string, unknown>): void {
    super.loadState(state)
    if (typeof state.cooldownLeft === 'number') this.cooldownLeft = state.cooldownLeft
  }

  tooltipRows(): TooltipRow[] {
    return this.signal ? [{ label: 'Reacts to', value: signalLabel(this.signal) }] : []
  }
}

registerComponent(Reaction)
