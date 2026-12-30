import { registerGraphType } from '../../../../graphTypes'

/** A game param no wire can carry (a list of pieces, a script): set on the node, in the param's own editor. */
registerGraphType({
  id: 'setting',
  label: 'Setting',
  domain: 'setting',
  discrete: true,
  fieldable: false,
  widget: null,
  unwired: true,
  tone: 'default',
  order: 98,
  inline: (raw) => (raw === undefined || raw === null ? null : { kind: 'setting', value: raw }),
  stored: (value) => (value.kind === 'setting' ? value.value : null)
})
