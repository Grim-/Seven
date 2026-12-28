import type { TraitHolder } from '../interfaces/TraitHolder'
import { Component, createComponent, registerComponent, type ComponentDef, type GameEntity, type TooltipRow } from '../core'
import { Trait } from './Trait'
import { OnTraitGained } from '../signals/progression/OnTraitGained'
import { OnTraitLost } from '../signals/progression/OnTraitLost'
import { TraitPayload } from '../signals/payloads/TraitPayload'

export class Traits extends Component implements TraitHolder {
  static readonly type: string = 'traits'
  static readonly LABEL: string = 'Traits'
  static readonly ICON: string = 'Sparkles'
  static readonly AUTHORING = 'traits' as const
  static readonly DESCRIPTION: string = 'Innate passive traits on an entity or character.'
  static readonly PARAMS = {}

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'traits belong on an entity'
  }

  get held(): Trait[] {
    return this.comps.filter((c): c is Trait => c instanceof Trait)
  }

  has(id: string): boolean {
    return this.held.some((t) => t.id === id)
  }

  hasActive(id: string): boolean {
    return this.held.some((t) => t.id === id && t.isActive())
  }

  byId(id: string): Trait | null {
    return this.held.find((t) => t.id === id) ?? null
  }

  grant(def: ComponentDef, opts: { sourceClass?: string; permanent?: boolean; key?: string; grantedBy?: { id: string; label: string } } = {}): Trait | null {
    const traitId = String(def.id ?? '')
    const existing = traitId ? this.byId(traitId) : null
    if (existing) {
      if (opts.permanent) existing.params.permanent = true
      return existing
    }
    const made = createComponent({
      ...def,
      type: Trait.type,
      ...(opts.sourceClass ? { sourceClass: opts.sourceClass } : {}),
      ...(opts.permanent !== undefined ? { permanent: opts.permanent } : {}),
      ...(opts.grantedBy ? { grantedBy: opts.grantedBy.id, grantedByLabel: opts.grantedBy.label } : {})
    })
    if (!(made instanceof Trait)) return null
    const group = made.exclusiveGroup
    if (group) for (const other of this.held.filter((t) => t.exclusiveGroup === group)) this.removeTrait(other, `replaced by ${made.title}`)
    made.key = opts.key ?? (opts.sourceClass ? `class:${opts.sourceClass}` : null)
    if (!this.add(made)) return null
    this.entity?.emit(OnTraitGained, TraitPayload.of({ trait: made.id, label: made.title, sourceClass: opts.sourceClass ?? '' }))
    return made
  }

  removeTrait(trait: Trait, reason = 'removed'): boolean {
    if (!this.remove(trait)) return false
    this.entity?.emit(OnTraitLost, TraitPayload.of({ trait: trait.id, label: trait.title, reason }))
    return true
  }

  revokeFrom(grantedBy: string): Trait[] {
    return this.held.filter((t) => t.grantedBy === grantedBy).filter((t) => this.removeTrait(t, 'revoked'))
  }

  removeById(id: string, reason = 'removed'): boolean {
    const found = this.byId(id)
    return found ? this.removeTrait(found, reason) : false
  }

  stripClassTraits(classId: string): number {
    let removed = 0
    for (const trait of [...this.held]) {
      if (trait.sourceClass === classId && !trait.isPermanent) {
        if (this.removeTrait(trait, `class:${classId}`)) removed += 1
      }
    }
    return removed
  }

  tooltipRows(): TooltipRow[] {
    return this.held.map((t) => ({
      label: t.title,
      value: t.isActive() ? t.sourceLabel || 'active' : 'inactive'
    }))
  }
}

registerComponent(Traits)
