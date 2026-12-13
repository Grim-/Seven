import { SignalBus } from './signals'
import type { Component, ComponentRecord, SignalSource } from './Component'
import { createComponent, restoreComponent, type ComponentDef } from './registry'
import type { Catalog } from './catalog'
import type { ConditionScope } from './scope'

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
}

export interface EntityLookup {
  find(uid: string): GameEntity | null
  /** Attempts to spend the entity's per-round combat reaction; returns false if already spent. */
  tryReaction?(uid: string): boolean
}

export class GameEntity implements SignalSource {
  readonly signals = new SignalBus()
  world: EntityLookup | null = null
  scope: ConditionScope | null = null
  link: string | null = null
  comps: Component[] = []
  at: number | null = null
  private live = false

  constructor(
    readonly uid: string,
    readonly template: TemplateRef,
    public name: string,
    readonly catalog: Catalog
  ) {}

  get named(): string {
    return this.link ?? this.name
  }

  comp<T extends Component>(Type: abstract new (...args: never[]) => T): T | null {
    for (const c of this.comps) if (c instanceof Type) return c
    return null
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

  emit(signal: string, payload: Record<string, unknown> = {}): void {
    this.signals.emit(signal, { ...payload, entity: this.uid })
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

  destroy(): void {
    if (this.live) this.emit('OnDestroy', {})
    this.stop()
  }

  stop(): void {
    for (const c of this.comps) c.detach()
    this.live = false
    this.signals.clear()
  }

  toRecord(): EntityRecord {
    return { uid: this.uid, template: { ...this.template }, name: this.name, comps: this.comps.map((c) => c.toJSON()), ...(this.at === null ? {} : { at: this.at }) }
  }

  static fromRecord(record: EntityRecord, catalog: Catalog): GameEntity {
    const entity = new GameEntity(record.uid, record.template, record.name, catalog)
    entity.at = typeof record.at === 'number' ? record.at : null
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
  entity.emit('OnSpawn', {})
  return entity
}
