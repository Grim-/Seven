import { registerRefType } from '../refType'

registerRefType({
  id: 'component',
  label: 'Piece',
  tone: 'accent',
  family: 'Rules & Items',
  order: 89.5,
  valueNode: { id: 'logic_component_ref', label: 'Piece', subgroup: 'gameRules', icon: 'Boxes' }
})
