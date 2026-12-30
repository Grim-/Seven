import { registerGraphType } from '../../../../graphTypes'

registerGraphType({
  id: 'entity',
  label: 'Character or Object',
  domain: 'entity',
  discrete: true,
  fieldable: false,
  widget: 'entity',
  tone: 'orange',
  family: 'Characters & Objects',
  order: 82,
  tagged: true,
  valueNode: { id: 'logic_entity_ref', label: 'Character or Object', subgroup: 'characters', icon: 'User' },
  unfolds: [
    { id: 'id', label: 'ID', type: 'string' },
    { id: 'map', label: 'Map', type: 'mapRef' },
    { id: 'position', label: 'Position', type: 'vec2' },
    { id: 'hp', label: 'Health', type: 'float' },
    { id: 'maxHp', label: 'Max Health', type: 'float' }
  ],
  partLabels: { id: 'ID', map: 'Map', position: 'Position', hp: 'Health', maxHp: 'Max Health' },
  partHints: { id: 'The character or object’s id', map: 'The map it is on', position: 'The tile it is on', hp: 'Its health now', maxHp: 'Its health when full' },
  inline: (raw) => (typeof raw === 'string' ? { kind: 'entity', id: raw } : null),
  stored: (value) => (value.kind === 'entity' ? value.id : null),
  describe: (value, nameOf) => (value.kind === 'entity' && value.id ? (value.name && value.name !== value.id ? value.name : nameOf(value.id)) : 'Nobody')
})
