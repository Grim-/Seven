import { registerGraphType } from '../../../../graphTypes'

registerGraphType({
  id: 'string',
  label: 'Text',
  domain: 'string',
  discrete: true,
  fieldable: false,
  widget: 'text',
  tone: 'default',
  family: 'Text & Choices',
  order: 80,
  valueNode: { id: 'logic_string', subgroup: 'basic', icon: 'Type', default: { kind: 'string', value: '' } },
  inline: (raw) => (typeof raw === 'string' ? { kind: 'string', value: raw } : null),
  stored: (value) => (value.kind === 'string' ? value.value : null),
  describe: (value) => (value.kind === 'string' && value.value ? value.value : 'No text')
})
