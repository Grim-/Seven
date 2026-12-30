import type { Handles } from '../interfaces/Handles'
import type { Fires } from '../interfaces/Fires'
import type { UpholdingCast } from '../interfaces/Upheld'
import { Component, evaluate, rollInt, type GameEntity, type SignalContext, type SignalPayload } from '../core'
import type { Point } from '@shared/shapes'
import type { EffectResult, ViewEvent } from '@shared/effects'
import type { EffectGroup } from '../effectGroups'

export interface EffectBranch {
  param: string
  label: string
  tone: 'pass' | 'fail'
  always?: boolean
}

/** Who an effect comes from, and who it is done to. */
export type EffectSide = 'user' | 'target'

export interface EffectLane {
  event: string
  label: string
}

export const MAX_CHAIN_DEPTH = 4

export interface UseContext {
  user: GameEntity
  target: GameEntity | null
  at: Point | null
  distance: number
  actorSheet?: string | null
  origin?: string
  linkPath?: string[]
  chainDepth?: number
  nonTriggering?: boolean
  collect?: (result: EffectResult) => void
  runStored?: (id: string, event: ActionEvent) => boolean
  view?: (event: ViewEvent) => void
  grantMovement?: (feet: number) => void
  /** The concentration cast this use keeps going, for whatever it leaves behind. */
  upheld?: UpholdingCast | null
  /** Uses given the same one roll the same dice. */
  diceSeed?: string
}

export interface ActionEvent extends UseContext {
  action: Action
  /** The signal that set this run off, when a reaction or trait fired it. Formulas read its fields as `trigger.<field>`. */
  trigger?: SignalPayload
  crit?: boolean
  [extra: string]: unknown
}

/** The run a use happens in, as the context signals it sends carry. `deeper` counts the step into a reaction chain. */
export function contextOf(ctx: UseContext, deeper = 0): SignalContext {
  return { view: ctx.view, collect: ctx.collect, chainDepth: (ctx.chainDepth ?? 0) + deeper, actorSheet: ctx.actorSheet, linkPath: ctx.linkPath, origin: ctx.origin }
}

/** What a name in a formula reads: `distance`, `user.<stat>`, `target.<stat>`, `trigger.<field>`, or a number the run carries. */
function formulaName(ctx: UseContext & { [extra: string]: unknown }, name: string): number | undefined {
  if (name === 'distance') return ctx.distance
  const [who, field] = name.split('.')
  const readers: Record<string, () => unknown> = {
    user: () => ctx.user.stat(field),
    target: () => ctx.target?.stat(field),
    trigger: () => (ctx.trigger as SignalPayload | undefined)?.toData()[field]
  }
  const v = field !== undefined && readers[who] ? readers[who]() : ctx[name]
  return typeof v === 'number' ? v : undefined
}

export function actionValue(formula: string, event: UseContext & { [extra: string]: unknown }, seed: string): number {
  let n = 0
  const resolved = event.user.catalog.formula(formula.trim()) ?? formula
  const mult = event.crit === true ? 2 : 1
  return evaluate(resolved, {
    value: (name) => formulaName(event, name),
    dice: (count, sides) => {
      let total = 0
      const rolls = Math.max(0, count * mult)
      for (let i = 0; i < rolls; i++) total += rollInt(event.user.uid, `${seed}:${n++}`, 1, sides)
      return total
    }
  })
}

/** Deterministic expected midpoint of a formula using average dice values for AI/tactical scoring. Throws, naming the formula, when it cannot be evaluated. */
export function expectedActionValue(formula: string, ctx: UseContext & { [extra: string]: unknown }): number {
  const resolved = ctx.user.catalog.formula(formula.trim()) ?? formula
  return evaluate(resolved, {
    value: (name) => formulaName(ctx, name),
    dice: (count, sides) => count * ((sides + 1) / 2)
  })
}

/** Returns true if any piece inside an Action belongs to the given EffectGroup (e.g. HARM). */
export function actionHasGroup(action: Action, group: EffectGroup): boolean {
  return action.pieces().some((p) => (p.constructor as typeof ActionPiece).GROUP === group)
}

/** Sums the tactical score of pieces listening to a given event lane inside an Action. */
export function chainScore(action: Action | null, signal: string, ctx: UseContext): number {
  if (!action || !signal) return 0
  return action
    .pieces()
    .filter((p) => String(p.params.on) === signal)
    .reduce((sum, p) => {
      const pick = (p.constructor as typeof ActionPiece).AIMS ? WHO[String(p.params.who)] : undefined
      const targeted: UseContext = pick ? { ...ctx, target: pick({ ...ctx, action }) } : ctx
      return sum + p.score(targeted)
    }, 0)
}

export abstract class Action extends Component implements Fires<UseContext> {
  static readonly LANES: EffectLane[] = []
  static readonly TRIES: boolean = true
  uses = 0

  get id(): string {
    return String(this.params.id)
  }

  /** Runs the pieces on one lane. `trigger` is the signal that set it off, if any. */
  fire(lane: string, ctx: UseContext, trigger?: SignalPayload): void {
    this.uses++
    this.emit(lane, { ...ctx, action: this, ...(trigger ? { trigger } : {}) })
  }

  pieces(): ActionPiece[] {
    return this.comps.filter((c): c is ActionPiece => c instanceof ActionPiece)
  }

  protected saveState(): Record<string, unknown> {
    return { uses: this.uses }
  }

  protected loadState(state: Record<string, unknown>): void {
    this.uses = Number(state.uses) || 0
  }
}

const WHO: Record<string, (event: ActionEvent) => GameEntity | null> = {
  target: (event) => event.target,
  caster: (event) => event.user
}

const originals = new WeakMap<ActionEvent, ActionEvent>()

export abstract class ActionPiece extends Component implements Handles<ActionEvent> {
  static readonly PARAMS_BASE = {
    on: { kind: 'text' as const, default: 'OnUse', description: 'Event this piece runs on.' },
    emit: { kind: 'text' as const, default: '', description: 'Event it sends to the next pieces. Empty sends nothing.' },
    who: { kind: 'choice' as const, choices: Object.keys(WHO), default: 'target', description: 'Who it acts on: the target, or the caster.' }
  }
  static readonly AIMS: boolean = true
  /** Whom it cannot do without, besides the one it aims at. */
  static readonly NEEDS: readonly EffectSide[] = []
  /** Asks or does something that is only right for one target, so a Logic Board does not take a whole Group for it. */
  static readonly ONE_AT_A_TIME: boolean = false
  /** Acts on the buff, trait or item that holds it, so it does nothing where nothing does (a Logic Board). */
  static readonly HOLDER_ONLY: boolean = false
  /** The condition kind that asks the same thing, for a piece that only asks: a Logic Board has that condition's check instead. */
  static readonly ASKS: string = ''
  static readonly SENTENCE: string = ''
  static readonly GROUP: EffectGroup | null = null
  static readonly ICON: string = 'Sparkles'
  static readonly BRANCHES: EffectBranch[] = [{ param: 'emit', label: 'If it works', tone: 'pass' }]

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Action ? true : 'this piece belongs inside an ability, item or reaction'
  }

  get action(): Action | null {
    return this.parent instanceof Action ? this.parent : null
  }

  onApplied(): void {
    super.onApplied()
    const action = this.action
    if (action) this.bind(action, String(this.params.on), (payload) => this.handle(this.aim(payload as ActionEvent)))
  }

  private aim(event: ActionEvent): ActionEvent {
    const pick = (this.constructor as typeof ActionPiece).AIMS ? WHO[String(this.params.who)] : undefined
    if (!pick) return event
    const aimed = { ...event, target: pick(event) }
    originals.set(aimed, event)
    return aimed
  }

  original(event: ActionEvent): ActionEvent {
    return originals.get(event) ?? event
  }

  abstract handle(event: ActionEvent): void

  next(event: ActionEvent, extra: Partial<ActionEvent> = {}): void {
    this.branch(event, String(this.params.emit), extra)
  }

  branch(event: ActionEvent, name: string, extra: Partial<ActionEvent> = {}): void {
    if (name) this.action?.emit(name, { ...this.original(event), ...extra })
  }

  seed(event: ActionEvent): string {
    // A piece is made anew for each run, so between runs only its place in the action is the same.
    if (event.diceSeed) return `${event.diceSeed}:${event.action.pieces().indexOf(this)}`
    return `${event.action.id}:${event.action.uses}:${this.uid}`
  }

  value(formula: string, event: ActionEvent): number {
    return actionValue(formula, event, this.seed(event))
  }

  report(event: ActionEvent, values: EffectResult['values'], line: string): void {
    event.collect?.({ effect: this.type, target: event.target?.uid ?? null, values, line })
  }

  canUse(_ctx: UseContext): true | string {
    return true
  }

  score(_ctx: UseContext): number {
    return 0
  }
}
