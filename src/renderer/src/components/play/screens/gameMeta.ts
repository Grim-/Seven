import type { Ability, Buff, Item, Trait } from '@shared/game/components'
import type { Catalog } from '@shared/game/core'
import { ABILITY_TEMPLATES, BUFF_TEMPLATES, ITEM_TEMPLATES, TRAIT_TEMPLATES } from '@shared/game/defs'

export interface ResolvedGameMeta {
  label: string
  image: string
  description: string
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function itemMeta(item: Item, catalog?: Catalog | null): ResolvedGameMeta {
  const tpl = catalog?.template(ITEM_TEMPLATES, item.id) ?? null
  return {
    label: text(item.params.label) || text(tpl?.label) || item.id,
    image: text(item.params.image) || text(tpl?.image),
    description: text(item.params.description) || text(tpl?.description)
  }
}

export function abilityMeta(ability: Ability, catalog?: Catalog | null): ResolvedGameMeta {
  const tpl = catalog?.template(ABILITY_TEMPLATES, ability.id) ?? null
  return {
    label: text(ability.params.label) || text(tpl?.label) || ability.id,
    image: text(ability.params.image) || text(tpl?.image),
    description: text(ability.params.description) || text(tpl?.description)
  }
}

export function buffMeta(buff: Buff, catalog?: Catalog | null): ResolvedGameMeta {
  const tpl = catalog?.template(BUFF_TEMPLATES, buff.id) ?? null
  return {
    label: text(tpl?.label) || text(buff.params.label) || buff.id,
    image: text(buff.params.image) || text(tpl?.image),
    description: text(buff.params.description) || text(tpl?.description)
  }
}

export function traitMeta(trait: Trait, catalog?: Catalog | null): ResolvedGameMeta {
  const tpl = catalog?.template(TRAIT_TEMPLATES, trait.id) ?? null
  return {
    label: text(trait.params.label) || text(tpl?.label) || trait.id,
    image: text(trait.params.image) || text(tpl?.image),
    description: text(trait.params.description) || text(tpl?.description)
  }
}
