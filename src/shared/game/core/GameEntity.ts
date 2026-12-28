import { SignalBus, blankPayload, type SignalContext, type SignalDef, type SignalHandler, type SignalPayload } from './signals'
import { OnDestroy } from './signals/lifecycle/OnDestroy'
import { OnSpawn } from './signals/lifecycle/OnSpawn'
import type { PerformContext, PerformResult } from './perform'
import type { Component, ComponentRecord, SignalSource } from './Component'
import { createComponent, restoreComponent, type ComponentDef } from './registry'
import type { Catalog } from './catalog'
import type { ConditionScope } from './scope'
import type { Owned } from '../interfaces/Owned'
import { isProvidesViews, type ProvidesViews } from '../interfaces/ProvidesViews'
import type { PieceView } from '../views/PieceView'
import { LoreFolioView } from '../views/defs/LoreFolioView'

export interface TemplateRef {
  kind: string
  id: string
}

export interface Template {
  image?: string
  ref: TemplateRef
  name: string
  description?: string
  components: ComponentDef[]
}

export interface EntityRecord {
  uid: string
  template: TemplateRef
  name: string
  comps: ComponentRecord[]
  at?: number
  /** The faction that owns it. */
  owner?: string
  /** In-world description (inscription, lore, appearance) carried by the entity itself. */
  description?: string
  /** Artwork carried by the entity itself. */
  image?: string
}

export interface EntityLookup {
  find(uid: string): GameEntity | null
  /** Attempts to spend the entity's per-round combat reaction; returns false if already spent. */
  tryReaction?(uid: string): boolean
}

export class GameEntity implements SignalSource<SignalPayload>, Owned, ProvidesViews {
  readonly signals = new SignalBus<SignalPayload>()
  world: EntityLookup | null = null
  scope: ConditionScope | null = null
  link: string | null = null
  comps: Component[] = []
  at: number | null = null
  /** The faction that owns it, or null. */
  owner: string | null = null
  /** In-world description carried by this entity itself. */
  description = ''
  /** Artwork carried by this entity itself. */
  image = ''
  private live = false

  constructor(
    readonly uid: string,
    readonly template: TemplateRef,
    public name: string,
    readonly catalog: Catalog
  ) {}

  ownedBy(): string | null {
    return this.owner
  }

  /** Diegetic views provided directly by this entity itself (without needing a piece). */
  ownViews(): PieceView[] {
    return this.description.trim() ? [new LoreFolioView(this)] : []
  }

  /** Every diegetic view offered by this entity's pieces and by the entity itself. */
  views(): PieceView[] {
    return [...this.comps.filter(isProvidesViews).flatMap((c) => c.views()), ...this.ownViews()]
  }

  get named(): string {
    return this.link ?? this.name
  }

  comp<T extends Component>(Type: abstract new (...args: never[]) => T): T | null {
    for (const c of this.comps) if (c instanceof Type) return c
    return null
  }

  /** Every piece on the entity, at any depth, that passes the guard (usually an interface's `is<Name>`). */
  all<T>(guard: (comp: Component) => comp is Component & T): (Component & T)[] {
    const out: (Component & T)[] = []
    const walk = (comps: Component[]): void => {
      for (const c of comps) {
        if (guard(c)) out.push(c)
        walk(c.comps)
      }
    }
    walk(this.comps)
    return out
  }

  /** The entity's piece of this class, adding a fresh one first when it has none. */
  ensure<T extends Component>(Type: (abstract new (...args: never[]) => T) & { readonly type: string }): T {
    const found = this.comp(Type)
    if (found) return found
    const made = createComponent({ type: Type.type })
    if (!(made instanceof Type) || !this.add(made)) throw new Error(`Could not add ${Type.type} to ${this.name}.`)
    return made
  }

  add(comp: Component): boolean {
    if (comp.canApply(this) !== true) return false
    comp.host = this
    this.comps.push(comp)
    if (this.live) comp.attach()
    return true
  }

  remove(comp: Component): boolean {
    const i = this.comps.indexOf(comp)
    if (i < 0) return false
    this.comps.splice(i, 1)
    comp.detach()
    comp.host = null
    return true
  }

  /** Sends a declared signal with its typed payload, and the run it happens in. */
  emit<P extends SignalPayload>(signal: SignalDef<P>, payload: P, context: SignalContext = {}): void {
    this.signals.emit(signal.id, payload, context)
  }

  /** Sends a signal named only by id (from authored data such as a wire), carrying its declared payload at defaults. */
  /** Carries out a verb through whichever of its pieces owns it; null when none does. */
  perform(verb: string, ctx: PerformContext): PerformResult | null {
    for (const comp of this.comps) {
      const done = comp.perform(verb, ctx)
      if (done) return done
    }
    return null
  }

  emitNamed(id: string, context: SignalContext = {}): void {
    this.signals.emit(id, blankPayload(id), context)
  }

  /** Hears a declared signal with its typed payload; returns the way to stop. */
  on<P extends SignalPayload>(signal: SignalDef<P>, fn: SignalHandler<P>): () => void {
    return this.signals.on(signal.id, fn as SignalHandler<SignalPayload>)
  }

  tickSim(seconds: number): void {
    for (const c of [...this.comps]) c.tickSim(seconds)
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

  /** A stat's current value from whichever component holds stats; null when nothing does. */
  stat(id: string): number | null {
    for (const c of this.comps) {
      const v = c.statValue(id)
      if (v !== null) return v
    }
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

  /** Collects net roll advantage/disadvantage flags across components on this entity. */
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

  start(): void {
    if (this.live) return
    this.live = true
    for (const c of this.comps) c.attach()
  }

  /** Its first moment in a world, once ever: every piece's `onSpawned` runs, then `OnSpawn` goes out. Call on a live entity before its first save. */
  spawned(): void {
    const walk = (list: Component[]): void => {
      for (const c of list) {
        c.onSpawned()
        walk(c.comps)
      }
    }
    walk(this.comps)
    this.emit(OnSpawn, new OnSpawn.payload())
  }

  destroy(): void {
    if (this.live) this.emit(OnDestroy, new OnDestroy.payload())
    this.stop()
  }

  stop(): void {
    for (const c of this.comps) c.detach()
    this.live = false
    this.signals.clear()
  }

  toRecord(): EntityRecord {
    return {
      uid: this.uid,
      template: { ...this.template },
      name: this.name,
      comps: this.comps.map((c) => c.toJSON()),
      ...(this.at === null ? {} : { at: this.at }),
      ...(this.owner ? { owner: this.owner } : {}),
      ...(this.description ? { description: this.description } : {}),
      ...(this.image ? { image: this.image } : {})
    }
  }

  static fromRecord(record: EntityRecord, catalog: Catalog): GameEntity {
    const entity = new GameEntity(record.uid, record.template, record.name, catalog)
    entity.at = typeof record.at === 'number' ? record.at : null
    entity.owner = typeof record.owner === 'string' && record.owner ? record.owner : null
    entity.description = typeof record.description === 'string' ? record.description : ''
    entity.image = typeof record.image === 'string' ? record.image : ''
    for (const r of record.comps) {
      const comp = restoreComponent(r)
      if (comp) entity.add(comp)
    }
    return entity
  }
}

export function isEntityVisible(entity: GameEntity | null | undefined): boolean {
  return !entity?.isInvisible()
}

export function spawn(template: Template, catalog: Catalog): GameEntity {
  const entity = new GameEntity(crypto.randomUUID(), template.ref, template.name, catalog)
  for (const def of template.components) {
    const comp = createComponent(def)
    if (comp) entity.add(comp)
  }
  entity.start()
  entity.spawned()
  return entity
}
