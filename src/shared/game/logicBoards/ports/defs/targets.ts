import { registerGraphType } from '../../../../graphTypes'

/** What an action that can be done to several is done to: one character or object, or a whole Group. */
registerGraphType({
  id: 'targets',
  label: 'Character, Object or Group',
  domain: 'entity',
  discrete: true,
  fieldable: false,
  widget: null,
  tone: 'orange',
  shape: 'collection',
  family: 'Characters & Objects',
  order: 84
})
