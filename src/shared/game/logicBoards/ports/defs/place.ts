import { registerRefType } from '../refType'

registerRefType({
  id: 'place',
  label: 'Place',
  tone: 'ok',
  family: 'World & Maps',
  order: 93,
  valueNode: { id: 'logic_place_ref', subgroup: 'world', icon: 'MapPin' }
})
