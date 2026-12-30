import { CONDITIONS, type EffectGroup } from '../../effectGroups'
import { createComponent, entryLink, registerComponent, type GameEntity, type TooltipRow } from '../../core'
import { ABILITY_KIND, ABILITY_TEMPLATES, TRAIT_KIND, TRAIT_TEMPLATES } from '../../templateKinds'
import { Abilities } from '../Abilities'
import { ActionPiece, type ActionEvent } from '../Action'
import { Traits } from '../Traits'

function grantSource(piece: ActionPiece): { id: string; label: string } {
  const action = piece.action
  const id = action?.id || piece.uid
  return { id, label: String(action?.params.label || action?.params.name || id) }
}

function holderOf<T extends Traits | Abilities>(target: GameEntity, Class: new (params: Record<string, unknown>) => T, type: string): T | null {
  const found = target.comp(Class)
  if (found) return found
  const made = createComponent({ type })
  return made instanceof Class && target.add(made) ? made : null
}

export class GrantTrait extends ActionPiece {
  static readonly type: string = 'action.grantTrait'
  static readonly DESCRIPTION: string = 'Gives the target a trait, marked as granted by this. A trait with an exclusive group replaces any other trait in that group.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    trait: { kind: 'template' as const, templateKind: TRAIT_TEMPLATES, default: '', description: 'Which trait.' }
  }
  static readonly SENTENCE: string = 'Grant {trait} to the {who}'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'Sparkles'

  tooltipRows(): TooltipRow[] {
    const id = String(this.params.trait)
    const def = id ? this.entity?.catalog.template(TRAIT_TEMPLATES, id) : null
    return id ? [{ label: 'Grants', value: String(def?.label || id) }] : []
  }

  handle(event: ActionEvent): void {
    const id = String(this.params.trait)
    const name = event.target?.named ?? 'No one'
    const def = id ? event.user.catalog.template(TRAIT_TEMPLATES, id) : null
    if (!def) return this.report(event, {}, 'There is no such trait to grant.')
    const traits = event.target ? holderOf(event.target, Traits, Traits.type) : null
    const label = entryLink(TRAIT_KIND, id)
    const made = traits?.grant({ ...def, id }, { grantedBy: grantSource(this) })
    if (!made) return this.report(event, { trait: id }, `${name} cannot gain ${label}.`)
    this.report(event, { trait: id }, `${name} gains ${label}.`)
    this.next(event)
  }
}

export class GrantAbility extends ActionPiece {
  static readonly type: string = 'action.grantAbility'
  static readonly DESCRIPTION: string = 'Teaches the target an ability, marked as granted by this.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    ability: { kind: 'template' as const, templateKind: ABILITY_TEMPLATES, default: '', description: 'Which ability.' }
  }
  static readonly SENTENCE: string = 'Teach {ability} to the {who}'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'Wand2'

  tooltipRows(): TooltipRow[] {
    const id = String(this.params.ability)
    const def = id ? this.entity?.catalog.template(ABILITY_TEMPLATES, id) : null
    return id ? [{ label: 'Teaches', value: String(def?.label || id) }] : []
  }

  handle(event: ActionEvent): void {
    const id = String(this.params.ability)
    const name = event.target?.named ?? 'No one'
    const def = id ? event.user.catalog.template(ABILITY_TEMPLATES, id) : null
    if (!def) return this.report(event, {}, 'There is no such ability to teach.')
    const abilities = event.target ? holderOf(event.target, Abilities, Abilities.type) : null
    const label = entryLink(ABILITY_KIND, id)
    const made = abilities?.grant({ ...def, id }, grantSource(this))
    if (!made) return this.report(event, { ability: id }, `${name} cannot learn ${label}.`)
    this.report(event, { ability: id }, `${name} learns ${label}.`)
    this.next(event)
  }
}

export class RevokeGrant extends ActionPiece {
  static readonly type: string = 'action.revokeGrant'
  static readonly DESCRIPTION: string = 'Takes back every trait and ability this granted to the target.'
  static readonly PARAMS = { ...ActionPiece.PARAMS_BASE }
  static readonly HOLDER_ONLY: boolean = true
  static readonly SENTENCE: string = 'Take back what this granted from the {who}'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'Eraser'

  handle(event: ActionEvent): void {
    const source = grantSource(this)
    const name = event.target?.named ?? 'No one'
    const traits = event.target?.comp(Traits)?.revokeFrom(source.id) ?? []
    const abilities = event.target?.comp(Abilities)?.revokeFrom(source.id) ?? []
    const count = traits.length + abilities.length
    this.report(event, { removed: count }, count ? `${name} loses what ${source.label} granted.` : `${name} has nothing from ${source.label}.`)
    this.next(event)
  }
}

registerComponent(GrantTrait)
registerComponent(GrantAbility)
registerComponent(RevokeGrant)
