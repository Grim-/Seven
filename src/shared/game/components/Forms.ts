import type { Shapeshifter } from '../interfaces/Shapeshifter'
import type { Animate } from '../interfaces/Animate'
import { Component, createComponents, ENTITY_HOST, registerComponent, restoreComponent, type ComponentDef, type ComponentRecord, type GameEntity, type TooltipRow, type Verb } from '../core'
import { OnBeforeDeath } from '../signals/body/OnBeforeDeath'
import { OnFormRevert } from '../signals/forms/OnFormRevert'
import { OnFormShift } from '../signals/forms/OnFormShift'
import { FormPayload } from '../signals/payloads/FormPayload'
import { manifestTypes } from '../beings/manifests'
import { Body } from './Body'

export interface FormLayer {
  form: string
  overlay: string[]
  displaced: ComponentRecord[]
  waiting?: ComponentRecord[]
}

export interface FormShell {
  type: string
  params: Record<string, unknown>
  comps: ComponentRecord[]
}

const manifestChoices = (): string[] => manifestTypes().map((m) => m.type)

export class Form extends Component {
  static readonly type: string = 'form'
  static readonly LABEL: string = 'Form'
  static readonly ICON: string = 'Repeat'
  static readonly DESCRIPTION: string = 'One shape the body can take. While it holds, its components lay over the body; each replaces the body\'s component of the same type. Give a form its own Health to give it its own health pool.'
  static readonly PARAMS = {
    id: { kind: 'text' as const, default: '', description: 'Identifier of this form.' },
    label: { kind: 'text' as const, default: '', description: 'Its name, e.g. "Wolf" or "The Knight".' },
    image: { kind: 'image' as const, default: '', description: 'Art for this form (token and card).', section: 'Appearance' },
    description: { kind: 'text' as const, default: '', description: 'What this form is like.' },
    manifest: { kind: 'choice' as const, get choices() { return manifestChoices() }, default: 'character', description: 'What the body is while in this form.' },
    overlay: { label: 'Components', kind: 'components' as const, host: ENTITY_HOST, default: [], description: 'Components the body takes on in this form.', section: 'Components' },
    revertAtZero: { kind: 'flag' as const, default: true, description: 'When this form\'s health runs out, it breaks back to the previous shape and the leftover damage carries over.' }
  }

  stash: ComponentRecord[] | null = null

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Forms ? true : 'a form belongs inside Forms'
  }

  get id(): string {
    return String(this.params.id || this.uid)
  }

  get title(): string {
    return String(this.params.label || this.id)
  }

  get manifest(): string {
    return String(this.params.manifest || 'character')
  }

  get image(): string {
    return String(this.params.image || '')
  }

  get revertAtZero(): boolean {
    return Boolean(this.params.revertAtZero)
  }

  get active(): boolean {
    return this.parent instanceof Forms && this.parent.layers.some((l) => l.form === this.id)
  }

  take(): Component[] {
    if (!this.stash) return createComponents(this.params.overlay as ComponentDef[])
    return this.stash.map((r) => restoreComponent(r)).filter((c): c is Component => c !== null)
  }

  keep(comps: Component[]): void {
    this.stash = comps.map((c) => c.toJSON())
  }

  override saveState(): Record<string, unknown> {
    return this.stash ? { stash: this.stash } : {}
  }

  override loadState(state: Record<string, unknown>): void {
    this.stash = Array.isArray(state.stash) ? (state.stash as ComponentRecord[]) : null
  }

  tooltipRows(): TooltipRow[] {
    return [{ label: this.title, value: this.active ? 'current' : this.manifest }]
  }
}

export class Forms extends Component implements Animate, Shapeshifter {
  static readonly type: string = 'forms'
  static readonly LABEL: string = 'Forms'
  static readonly ICON: string = 'Repeat'
  static readonly DESCRIPTION: string = 'Shapes this body can shift between (a sword that becomes a knight, a druid that becomes a wolf). It is still one body: shifting changes it, never copies it.'
  static readonly PARAMS = {
    baseManifest: { kind: 'choice' as const, get choices() { return manifestChoices() }, default: 'item', description: 'What the body is in its own shape.' },
    baseLabel: { kind: 'text' as const, default: '', description: 'Name of its own shape, shown on the revert action.' },
    maxDepth: { kind: 'number' as const, default: 1, min: 1, max: 5, description: 'How many forms can be stacked (a form shifting again).' }
  }

  animates(): true {
    return true
  }

  layers: FormLayer[] = []
  shell: FormShell | null = null
  holder: string | null = null

  canApply(): true {
    return true
  }

  get forms(): Form[] {
    return this.comps.filter((c): c is Form => c instanceof Form)
  }

  form(id: string): Form | null {
    return this.forms.find((f) => f.id === id) ?? null
  }

  override tokenGlyphs(context: import('../core/Component').TokenContext): import('../core/Component').TokenGlyph[] {
    const form = this.top
    return !context.carried && form ? [{ tone: 'purple', portrait: form.image }, { mark: '◇', tone: 'purple' }] : []
  }

  get top(): Form | null {
    const layer = this.layers.at(-1)
    return layer ? this.form(layer.form) : null
  }

  get manifest(): string {
    return this.top?.manifest ?? String(this.params.baseManifest || 'item')
  }

  private get body(): Component | GameEntity | null {
    return this.parent ?? this.host
  }

  shift(id: string): true | string {
    const form = this.form(id)
    const body = this.body
    if (!form || !body) return 'there is no such form'
    if (form.active) return `already ${form.title}`
    if (this.layers.length >= Math.max(1, Number(this.params.maxDepth) || 1)) return 'cannot shift any further'
    const layer: FormLayer = { form: form.id, overlay: [], displaced: [], waiting: form.take().map((c) => c.toJSON()) }
    this.layers.push(layer)
    const added = this.settle(layer, body)
    if (added.some((c) => c instanceof Body && c.get() <= 0)) {
      this.revert()
      return `${form.title} is too spent to take`
    }
    this.entity?.emit(OnFormShift, FormPayload.of({ form: form.id, manifest: this.manifest }))
    return true
  }

  settleAll(): void {
    const body = this.body
    if (body) for (const layer of this.layers) this.settle(layer, body)
  }

  private settle(layer: FormLayer, body: Component | GameEntity): Component[] {
    const added: Component[] = []
    const waiting: ComponentRecord[] = []
    for (const rec of layer.waiting ?? []) {
      const comp = restoreComponent(rec)
      if (!comp || comp.canApply(body) !== true) {
        waiting.push(rec)
        continue
      }
      for (const old of body.comps.filter((c) => c.type === comp.type && c !== this)) {
        body.remove(old)
        layer.displaced.push(old.toJSON())
      }
      if (body.add(comp)) {
        added.push(comp)
        layer.overlay.push(comp.uid)
      }
    }
    layer.waiting = waiting
    return added
  }

  revert(overflow = 0): true | string {
    const layer = this.layers.pop()
    const body = this.body
    if (!layer || !body) return 'it is already in its own shape'
    const form = this.form(layer.form)
    const overlay = body.comps.filter((c) => layer.overlay.includes(c.uid))
    for (const c of overlay) body.remove(c)
    form?.keep([...overlay, ...(layer.waiting ?? []).map((r) => restoreComponent(r)).filter((c): c is Component => c !== null)])
    for (const rec of layer.displaced) {
      const back = restoreComponent(rec)
      if (back) body.add(back)
    }
    const health = this.entity?.comp(Body)
    if (overflow > 0 && health) {
      health.change(-overflow)
      if (health.get() <= 0) health.kill('form broke')
    }
    this.entity?.emit(OnFormRevert, FormPayload.of({ form: layer.form, manifest: this.manifest }))
    return true
  }

  onApplied(): void {
    super.onApplied()
    const self = this.entity
    if (!self) return
    this.listen(self, OnBeforeDeath, (payload) => {
      if (!this.top?.revertAtZero) return
      this.revert(payload.overflow)
    })
  }

  affordances(): Verb[] {
    const shifts: Verb[] = this.layers.length >= Math.max(1, Number(this.params.maxDepth) || 1)
      ? []
      : this.forms.filter((f) => !f.active).map((f) => ({ id: 'transform', key: `transform:${f.id}`, label: `Become ${f.title}`, rank: 15, subject: f.id }))
    const back: Verb[] = this.layers.length ? [{ id: 'revert', label: `Return to ${String(this.params.baseLabel || 'own shape')}`, rank: 16 }] : []
    return [...shifts, ...back]
  }

  override saveState(): Record<string, unknown> {
    return { layers: this.layers.map((l) => ({ ...l, waiting: l.waiting ?? [] })), ...(this.shell ? { shell: this.shell } : {}), ...(this.holder ? { holder: this.holder } : {}) }
  }

  override loadState(state: Record<string, unknown>): void {
    this.layers = Array.isArray(state.layers) ? (state.layers as FormLayer[]) : []
    this.shell = state.shell && typeof state.shell === 'object' ? (state.shell as FormShell) : null
    this.holder = typeof state.holder === 'string' ? state.holder : null
  }

  tooltipRows(): TooltipRow[] {
    const top = this.top
    return [{ label: 'Form', value: top ? top.title : String(this.params.baseLabel || 'own shape') }]
  }
}

registerComponent(Form)
registerComponent(Forms)
