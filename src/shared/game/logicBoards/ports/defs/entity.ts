import { registerGraphType } from '../../../../graphTypes'

registerGraphType({
  id: 'entity',
  label: 'Entity',
  domain: 'entity',
  discrete: true,
  fieldable: false,
  widget: 'entity',
  tone: 'accent',
  order: 82,
  tagged: true,
  valueNode: { id: 'logic_entity_ref', subgroup: 'characters', icon: 'User' },
  unfolds: [
    { id: 'id', type: 'string' },
    { id: 'position', type: 'vec2' },
    { id: 'hp', type: 'float' },
    { id: 'maxHp', type: 'float' }
  ],
  inline: (raw) => (typeof raw === 'string' ? { kind: 'entity', id: raw } : null),
  stored: (value) => (value.kind === 'entity' ? value.id : null)
})
