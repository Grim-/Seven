import { registerGraphType } from '../../../../graphTypes'

registerGraphType({
  id: 'entityList',
  label: 'Entities',
  domain: 'entityList',
  discrete: true,
  fieldable: false,
  widget: 'entityList',
  tone: 'accent',
  order: 83,
  valueNode: { id: 'logic_entity_list_ref', subgroup: 'characters', icon: 'Users' },
  inline: (raw) =>
    Array.isArray(raw) && raw.every((v) => typeof v === 'string') ? { kind: 'entityList', ids: [...(raw as string[])] } : null,
  stored: (value) => (value.kind === 'entityList' ? [...value.ids] : null)
})
