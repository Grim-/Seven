import type { Captor } from '../interfaces/Captor'
import type { Animate } from '../interfaces/Animate'
import type { Boardable } from '../interfaces/Boardable'
import { Component, registerComponent, restoreComponent, type ConditionDef, GameEntity, type EntityRecord, type TooltipRow, type Verb } from '../core'
import { conditionsHold } from '../rules/conditions'
import { Resource } from './Resource'
import { Mind } from './Mind'
import { sealPolicies, sealPolicy } from './sealPolicies'

export interface SealedHome {
  site: string
  key: string
  state: Record<string, unknown>
}

export interface SealedBeing {
  uid: string
  name: string
  image: string
  record: EntityRecord
  home: SealedHome | null
}

export class Containment extends Component implements Animate, Boardable, Captor {
  static readonly type: string = 'containment'
  static readonly LABEL: string = 'Containment'
  static readonly ICON: string = 'FlaskConical'
  static readonly DESCRIPTION: string = 'A vessel that can seal beings inside it (a jar, a lamp, a soul gem). A sealed being travels with the vessel and comes out where the vessel is.'
  static readonly PARAMS = {
    interiorMap: { kind: 'text' as const, default: '', description: 'Map of the space inside.', section: 'Interior' },
    interiorPlace: { kind: 'worldPlace' as const, default: '', description: 'Entrance inside the container.', section: 'Interior' },
    onVesselDestroyed: { kind: 'choice' as const, choices: ['release', 'destroy', 'trap'], default: 'release', description: 'Fate of the occupants if the container breaks.' },
    binding: { kind: 'storedAction' as const, default: '', description: 'Storyboard for a service performed by a bound occupant.', section: 'Binding' },
    wishes: { kind: 'template' as const, templateKind: 'stat', default: '', description: 'Optional resource spent by the bound occupant per service.', section: 'Binding' },
    capacity: { kind: 'number' as const, default: 1, min: 1, max: 20, description: 'How many beings it can hold.' },
    reach: { kind: 'number' as const, default: 160, min: 0, max: 2000, description: 'How close (map pixels) a being must stand to be sealed. 0 means any distance on the same map.' },
    accepts: { kind: 'conditions' as const, default: [], description: 'Only beings these hold for can be sealed (checked on the being). Empty accepts any.', section: 'Conditions' },
    sealCheck: { kind: 'template' as const, templateKind: 'check', default: '', description: 'Check the being rolls to resist. Empty seals without a roll.' },
    sealDc: { kind: 'number' as const, default: 12, min: 0, max: 40, description: 'The being resists if its roll meets or beats this.' },
    whileSealed: { kind: 'choice' as const, get choices() { return sealPolicies().map((p) => p.id) }, get labels() { return Object.fromEntries(sealPolicies().map((p) => [p.id, p.label])) }, default: 'frozen', description: 'What life is like inside.' }
  }

  animates(): true {
    return true
  }

  sealed: SealedBeing[] = []

  canApply(): true {
    return true
  }

  get interiorMap(): string {
    return String(this.params.interiorMap || '').trim()
  }

  get interiorPlace(): string {
    return String(this.params.interiorPlace || '').trim()
  }

  spaceInside() {
    return this.interiorMap ? { map: this.interiorMap, spot: null, place: this.interiorPlace } : null
  }

  get binding(): string {
    return String(this.params.binding || '').trim()
  }

  spendWish(uid: string, catalog: import('../core').Catalog): boolean {
    const bound = this.sealed.find(s => s.uid === uid)
    if (!bound || !this.binding) return false
    const stat = String(this.params.wishes || '')
    if (!stat) return true
    const actor = GameEntity.fromRecord(bound.record, catalog)
    if (!Resource.of(actor, stat)?.spend(1)) return false
    bound.record = actor.toRecord()
    return true
  }

  override tokenGlyphs(_context: import('../core/Component').TokenContext): import('../core/Component').TokenGlyph[] {
    return this.sealed.length ? [{ mark: '◆', tone: 'accent' }] : []
  }

  get room(): number {
    return Math.max(1, Number(this.params.capacity) || 1) - this.sealed.length
  }

  get reach(): number {
    return Math.max(0, Number(this.params.reach) || 0)
  }

  get sealCheck(): string {
    return String(this.params.sealCheck || '')
  }

  get sealDc(): number {
    return Number(this.params.sealDc) || 0
  }

  private get policy() {
    return sealPolicy(String(this.params.whileSealed || 'frozen'))
  }

  accepts(being: GameEntity): true | string {
    if (this.room <= 0) return 'it is full'
    return conditionsHold((this.params.accepts as ConditionDef[]) ?? [], being, `${being.uid}:${this.uid}`) ? true : `${being.name} cannot be held by it`
  }

  seal(being: SealedBeing): void {
    this.sealed = [...this.sealed, being]
  }

  holding(): string[] {
    return this.sealed.map((s) => s.uid)
  }

  release(uid: string): SealedBeing | null {
    const found = this.sealed.find((s) => s.uid === uid) ?? null
    this.sealed = this.sealed.filter((s) => s.uid !== uid)
    return found
  }

  persona(uid: string): string {
    const being = this.sealed.find((s) => s.uid === uid)
    const mind = (being?.record.comps ?? []).map((r) => restoreComponent(r)).find((c): c is Mind => c instanceof Mind)
    return mind?.persona ?? ''
  }

  nameOf(uid: string): string {
    return this.sealed.find((s) => s.uid === uid)?.name ?? ''
  }

  tickSim(seconds: number): void {
    super.tickSim(seconds)
    const catalog = this.entity?.catalog
    if (!catalog || !this.sealed.length) return
    this.sealed = this.sealed.map((s) => ({ ...s, record: this.policy.tick(s.record, seconds, catalog) }))
  }

  affordances(): Verb[] {
    const actions: Verb[] = this.interiorMap ? [{ id: 'enterInterior', label: 'Enter {name}', rank: 12 }] : []
    return actions.concat(this.sealed.flatMap((s): Verb[] => {
      const talk: Verb[] = this.policy.talks && this.persona(s.uid) ? [{ id: 'talk', key: `talk:${s.uid}`, label: `Talk to ${s.name}`, rank: 6, subject: s.uid }] : []
      const services: Verb[] = this.binding ? [{ id: 'invokeBinding', key: 'invoke:' + s.uid, label: 'Call on ' + s.name, rank: 7, subject: s.uid }] : []
      return [...talk, ...services, { id: 'release', key: `release:${s.uid}`, label: `Release ${s.name}`, rank: 18, subject: s.uid }]
    }))
  }

  override saveState(): Record<string, unknown> {
    return this.sealed.length ? { sealed: this.sealed } : {}
  }

  override loadState(state: Record<string, unknown>): void {
    this.sealed = Array.isArray(state.sealed) ? (state.sealed as SealedBeing[]) : []
  }

  tooltipRows(): TooltipRow[] {
    return [{ label: 'Holds', value: this.sealed.length ? this.sealed.map((s) => s.name).join(', ') : 'nothing' }]
  }
}

registerComponent(Containment)
