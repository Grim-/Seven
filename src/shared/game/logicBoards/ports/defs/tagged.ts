import { graphTypeRegistry, registerGraphConversion, registerGraphType } from '../../../../graphTypes'

/** Takes anything whose type carries tags (`GraphTypeDef.tagged`): Has Tag's Thing input. */
registerGraphType({
  id: 'tagged',
  label: 'Anything with Tags',
  domain: 'ref',
  discrete: true,
  fieldable: false,
  widget: null,
  tone: 'accent',
  family: 'Rules & Items',
  order: 98
})

registerGraphConversion({
  id: 'tagged',
  order: 4,
  applies: (from, to) => to.type === 'tagged' && from.type !== 'tagged',
  resolve: (from) =>
    graphTypeRegistry.get(from.type)?.tagged
      ? { result: { type: from.type } }
      : { reject: 'Takes something with tags: a character, creature, Item, Ability, Buff, Trait, Class or World' },
  convert: (value) => value
})
