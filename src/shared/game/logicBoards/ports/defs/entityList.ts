import { registerGraphType } from '../../../../graphTypes'

registerGraphType({
  id: 'entityList',
  label: 'Character Group',
  domain: 'entityList',
  discrete: true,
  fieldable: false,
  widget: 'entityList',
  tone: 'orange',
  shape: 'collection',
  family: 'Characters & Objects',
  order: 83,
  valueNode: { id: 'logic_entity_list_ref', label: 'Character Group', subgroup: 'characters', icon: 'Users' },
  inline: (raw) =>
    Array.isArray(raw) && raw.every((v) => typeof v === 'string') ? { kind: 'entityList', ids: [...(raw as string[])] } : null,
  stored: (value) => (value.kind === 'entityList' ? [...value.ids] : null),
  describe: (value, nameOf) => (value.kind === 'entityList' && value.ids.length ? value.ids.map(nameOf).join(', ') : 'Nobody')
})
