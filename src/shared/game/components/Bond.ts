import type { Speaker } from '../interfaces/Speaker'
import type { Captor } from '../interfaces/Captor'
import type { Animate } from '../interfaces/Animate'
import { Component, createComponents, ENTITY_HOST, registerComponent, restoreComponent, type ComponentDef, type ComponentRecord, type ConditionDef, type GameEntity, type TooltipRow, type Verb } from '../core'
import { OnBondTakeover } from '../signals/bonds/OnBondTakeover'
import { OnBeforeDeath } from '../signals/body/OnBeforeDeath'
import { BondPayload } from '../signals/payloads/BondPayload'
import { conditionsHold } from '../rules/conditions'
import { Body } from './Body'
import { isCarried } from './Inventory'
import { Mind } from './Mind'

export type BondControl = 'host' | 'shared' | 'inner'

export class Bond extends Component implements Animate, Captor, Speaker {
  static readonly type: string = 'bond'
  static readonly LABEL: string = 'Bond'
  static readonly ICON: string = 'Link'
  static readonly DESCRIPTION: string = 'Another being living inside this one (a spirit in a blade, a passenger in a mind). Give the inner being a Mind to let it speak. Pieces placed in the bond are what it grants its host while it is inside.'
  static readonly PARAMS = {
    label: { kind: 'text' as const, default: '', description: 'Name of the inner being.' },
    image: { kind: 'image' as const, default: '', description: 'Art for the inner being (token and card when it steps out).', section: 'Appearance' },
    description: { kind: 'text' as const, default: '', description: 'What the inner being is.' },
    inner: { label: 'Inner being', kind: 'components' as const, host: ENTITY_HOST, default: [], description: 'The inner being\'s own pieces (Mind, Health, Stats…). They stay with it, not the host.', section: 'Inner being' },
    revealWhen: { kind: 'conditions' as const, default: [], description: 'Keep the bond secret until these hold. Empty means it is known.', section: 'Conditions' },
    voice: { kind: 'choice' as const, default: 'all', choices: ['none', 'hostOnly', 'all'], labels: { none: 'Silent', hostOnly: 'Only whoever carries it', all: 'Anyone' }, description: 'Who can talk to the inner being through its host.' },
    canStepOut: { kind: 'flag' as const, default: false, description: 'The inner being can step out and stand on the map as its own character, and step back in.' },
    control: { kind: 'choice' as const, default: 'host', choices: ['host', 'shared', 'inner'], labels: { host: 'The host', shared: 'Shared', inner: 'The inner being' }, description: 'Who steers the host body.' },
    takeover: { kind: 'conditions' as const, default: [], description: 'When these hold, the inner being takes control of the host.', section: 'Conditions' },
    onHostDeath: { kind: 'choice' as const, default: 'nothing', choices: ['nothing', 'takesOver'], labels: { nothing: 'Nothing', takesOver: 'Takes over the body' }, description: 'What the inner being does when its host would die.' },
    takeoverHealth: { kind: 'number' as const, default: 0.5, min: 0.05, max: 1, step: 0.05, description: 'Share of the host\'s health it keeps when the inner being takes over at death.' }
  }

  animates(): true {
    return true
  }

  held: ComponentRecord[] | null = null
  out = false
  taken = false

  canApply(): true {
    return true
  }

  get title(): string {
    return String(this.params.label ?? '').trim() || (this.entity?.named ?? '')
  }

  get image(): string {
    return String(this.params.image || '')
  }

  get innerUid(): string {
    return `${this.uid}-inner`
  }

  get canStepOut(): boolean {
    return Boolean(this.params.canStepOut)
  }

  innerComps(): Component[] {
    if (!this.held) return createComponents(this.params.inner as ComponentDef[])
    return this.held.map((r) => restoreComponent(r)).filter((c): c is Component => c !== null)
  }

  holding(): string[] {
    return this.out ? [] : [this.innerUid]
  }

  release(): ComponentRecord[] {
    const recs = this.innerComps().map((c) => c.toJSON())
    this.held = null
    this.out = true
    return recs
  }

  absorb(recs: ComponentRecord[]): void {
    this.held = recs
    this.out = false
  }

  get speaker(): Mind | null {
    return this.innerComps().find((c): c is Mind => c instanceof Mind) ?? null
  }

  get persona(): string {
    return this.speaker?.persona ?? ''
  }

  private get body(): Component | GameEntity | null {
    return this.parent ?? this.host
  }

  revealed(viewer: GameEntity | null = this.entity): boolean {
    return conditionsHold((this.params.revealWhen as ConditionDef[]) ?? [], viewer, `${viewer?.uid}:${this.uid}`)
  }

  override tokenGlyphs(context: import('../core/Component').TokenContext): import('../core/Component').TokenGlyph[] {
    return !this.out && this.revealed(context.viewer) ? [{ mark: '∞', tone: 'cyan' }] : []
  }

  get control(): BondControl {
    if (this.out) return 'host'
    if (this.taken) return 'inner'
    const rules = (this.params.takeover as ConditionDef[]) ?? []
    if (rules.length && conditionsHold(rules, this.entity, `${this.uid}:takeover`)) return 'inner'
    return String(this.params.control || 'host') as BondControl
  }

  private get audible(): boolean {
    const voice = String(this.params.voice || 'all')
    return voice === 'all' || (voice === 'hostOnly' && isCarried(this))
  }

  modifyStat(domain: string, key: string, value: number): number {
    return this.out ? value : super.modifyStat(domain, key, value)
  }

  modifyStatLate(domain: string, key: string, value: number): number {
    return this.out ? value : super.modifyStatLate(domain, key, value)
  }

  modifyIncomingDamage(amount: number, hit: { type: string; cause: string; source: GameEntity | null }): number {
    return this.out ? amount : super.modifyIncomingDamage(amount, hit)
  }

  rollFlags(scope: 'incoming' | 'outgoing'): { advantage: boolean; disadvantage: boolean } {
    return this.out ? { advantage: false, disadvantage: false } : super.rollFlags(scope)
  }

  onApplied(): void {
    super.onApplied()
    const self = this.entity
    if (!self) return
    this.listen(self, OnBeforeDeath, () => {
      if (this.out || String(this.params.onHostDeath) !== 'takesOver') return
      const health = self.comp(Body)
      if (!health) return
      this.taken = true
      health.set(Math.max(1, health.max() * (Number(this.params.takeoverHealth) || 0.5)))
      self.emit(OnBondTakeover, BondPayload.of({ bond: this.uid, inner: this.title }))
    })
  }

  affordances(): Verb[] {
    if (!this.revealed()) return []
    if (this.out) return [{ id: 'recall', key: `recall:${this.uid}`, label: `Call ${this.title} back`, rank: 17, subject: this.uid }]
    const talk: Verb[] = this.persona && this.audible ? [{ id: 'talk', key: `talk:${this.uid}`, label: `Talk to ${this.title}`, rank: 6, subject: this.uid }] : []
    const step: Verb[] = this.canStepOut && this.body ? [{ id: 'manifest', key: `manifest:${this.uid}`, label: `Let ${this.title} out`, rank: 17, subject: this.uid }] : []
    return [...talk, ...step]
  }

  override saveState(): Record<string, unknown> {
    return { ...(this.held ? { held: this.held } : {}), ...(this.out ? { out: true } : {}), ...(this.taken ? { taken: true } : {}) }
  }

  override loadState(state: Record<string, unknown>): void {
    this.held = Array.isArray(state.held) ? (state.held as ComponentRecord[]) : null
    this.out = state.out === true
    this.taken = state.taken === true
  }

  tooltipRows(): TooltipRow[] {
    if (!this.revealed()) return []
    const where = this.out ? 'stepped out' : this.control === 'host' ? 'inside' : `inside, ${this.control === 'inner' ? 'in control' : 'sharing control'}`
    return [{ label: this.title, value: where }]
  }
}

registerComponent(Bond)
