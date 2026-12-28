import { resolveParams, type ParamSchema } from './params'
import { SignalBus, type SignalDef, type SignalHandler, type SignalPayload } from './signals'
import type { GameEntity } from './GameEntity'
import type { Verb } from './verbs'
import type { Act, PerformContext, PerformResult } from './perform'
import type { WireSignal } from './wires'

export interface ComponentRecord {
  uid: string
  type: string
  params: Record<string, unknown>
  state: Record<string, unknown>
  comps: ComponentRecord[]
}

/** Anything signals can be heard on: entities carry typed game signals, pieces carry their own lane events. */
export interface SignalSource<P = unknown> {
  readonly signals: SignalBus<P>
}

/** An event on a piece's own lanes (an ability's OnUse, a branch it emits). */
export type LaneEvent = Record<string, unknown>

export interface SheetNode {
  kind: string
  [field: string]: unknown
}

export interface TooltipRow {
  label: string
  value: string
}

const EPSILON = 1e-6

export interface TokenContext {
  viewer: GameEntity | null
  aboard: number
  heading?: number
  carried: boolean
}

export interface TokenGlyph {
  tone: 'accent' | 'cyan' | 'purple' | 'ok' | 'dim'
  mark?: string
  portrait?: string
  hull?: { image: string; heading: number; crew: number }
}

export abstract class Component implements SignalSource<LaneEvent> {
  static readonly type: string = ''
  static readonly DESCRIPTION: string = ''
  static readonly PARAMS: ParamSchema = {}

  readonly uid: string
  readonly params: Record<string, unknown>
  parent: Component | null = null
  host: GameEntity | null = null
  comps: Component[] = []
  private own: SignalBus<LaneEvent> | null = null
  private bindings: (() => void)[] = []
  private intervals: Record<string, number> = {}
  private attached = false

  constructor(params: Record<string, unknown>, uid: string = crypto.randomUUID()) {
    this.uid = uid
    this.params = resolveParams((this.constructor as typeof Component).PARAMS, params)
  }

  get type(): string {
    return (this.constructor as typeof Component).type
  }

  get entity(): GameEntity | null {
    return this.host ?? this.parent?.entity ?? null
  }

  get signals(): SignalBus<LaneEvent> {
    this.own ??= new SignalBus()
    return this.own
  }

  canApply(_host: Component | GameEntity): true | string {
    return true
  }

  /** Whether this, as a host, takes that piece (every piece, unless the host says otherwise). */
  takesPiece(_piece: Component): boolean {
    return true
  }

  comp<T extends Component>(Type: abstract new (...args: never[]) => T): T | null {
    for (const c of this.comps) if (c instanceof Type) return c
    return null
  }

  add(comp: Component): boolean {
    if (comp.canApply(this) !== true) return false
    comp.parent = this
    this.comps.push(comp)
    if (this.attached) comp.attach()
    return true
  }

  remove(comp: Component): boolean {
    const i = this.comps.indexOf(comp)
    if (i < 0) return false
    this.comps.splice(i, 1)
    comp.detach()
    comp.parent = null
    return true
  }

  attach(): void {
    if (this.attached) return
    this.attached = true
    this.unbind()
    this.onApplied()
    for (const c of this.comps) c.attach()
  }

  detach(): void {
    for (const c of this.comps) c.detach()
    if (!this.attached) return
    this.attached = false
    this.onRemoved()
  }

  /** Runs every time the thing it is on goes live (first spawn, and each load after). */
  onApplied(): void {}

  /** Runs once ever: the first time the thing it is on comes into being in a world, after `onApplied` and before its state is first saved. First set up goes here. */
  onSpawned(): void {}

  onRemoved(): void {
    this.unbind()
  }

  bind<P>(source: SignalSource<P>, signal: string, fn: SignalHandler<P>): void {
    this.bindings.push(source.signals.on(signal, fn))
  }

  /** Hears a declared signal on an entity with its typed payload. */
  listen<P extends SignalPayload>(source: SignalSource<SignalPayload>, signal: SignalDef<P>, fn: SignalHandler<P>): void {
    this.bind(source, signal.id, fn as SignalHandler<SignalPayload>)
  }

  unbind(): void {
    for (const off of this.bindings) off()
    this.bindings = []
  }

  emit(lane: string, event: LaneEvent = {}): void {
    this.signals.emit(lane, event)
  }

  tickSim(seconds: number): void {
    for (const c of [...this.comps]) c.tickSim(seconds)
  }

  repeatEvery(key: string, interval: number, seconds: number, fn: () => void): void {
    if (interval <= 0) return fn()
    let elapsed = (this.intervals[key] ?? 0) + seconds
    while (elapsed >= interval - EPSILON) {
      elapsed -= interval
      fn()
    }
    this.intervals[key] = elapsed
  }

  modifyStat(domain: string, key: string, value: number): number {
    let out = value
    for (const c of this.comps) out = c.modifyStat(domain, key, out)
    return out
  }

  modifyStatLate(domain: string, key: string, value: number): number {
    let out = value
    for (const c of this.comps) out = c.modifyStatLate(domain, key, out)
    return out
  }

  /** The current value of a stat when this component holds stats (Body); null otherwise. */
  statValue(_id: string): number | null {
    return null
  }

  modifyIncomingDamage(amount: number, hit: { type: string; cause: string; source: GameEntity | null }): number {
    let out = amount
    for (const c of this.comps) out = c.modifyIncomingDamage(out, hit)
    return out
  }

  isInvisible(): boolean {
    return this.comps.some((c) => c.isInvisible())
  }

  /** Collects roll advantage/disadvantage flags contributed by child buffs/traits. */
  rollFlags(scope: 'incoming' | 'outgoing'): { advantage: boolean; disadvantage: boolean } {
    let advantage = false
    let disadvantage = false
    for (const c of this.comps) {
      const f = c.rollFlags(scope)
      if (f.advantage) advantage = true
      if (f.disadvantage) disadvantage = true
    }
    return { advantage, disadvantage }
  }

  protected saveState(): Record<string, unknown> {
    return {}
  }

  protected loadState(_state: Record<string, unknown>): void {}

  toJSON(): ComponentRecord {
    return { uid: this.uid, type: this.type, params: { ...this.params }, state: { ...this.saveState(), intervals: { ...this.intervals } }, comps: this.comps.map((c) => c.toJSON()) }
  }

  fromJSON(record: ComponentRecord): void {
    const intervals = record.state.intervals
    this.intervals = intervals && typeof intervals === 'object' ? { ...(intervals as Record<string, number>) } : {}
    this.loadState(record.state)
  }

  sheet(): SheetNode[] {
    return []
  }

  tokenGlyphs(_context: TokenContext): TokenGlyph[] {
    return []
  }

  tooltipRows(): TooltipRow[] {
    return []
  }

  affordances(): Verb[] {
    return []
  }

  /** Carries out one of its verbs headless, the same for a player, a spell, a board or an agent. Null when the verb is not its own. */
  perform(_verb: string, _ctx: PerformContext): PerformResult | null {
    return null
  }

  emits(): WireSignal[] {
    return []
  }

  /** What it can do or have done to it by id: one list for wires, boards, triggers and its own mind. Each runs through `perform` when the piece owns it, and is sent on as a signal either way. */
  acts(): Act[] {
    return []
  }
}
