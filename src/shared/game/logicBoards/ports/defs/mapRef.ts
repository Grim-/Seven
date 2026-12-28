import { registerRefType } from '../refType'

registerRefType({
  id: 'mapRef',
  label: 'Map',
  tone: 'ok',
  family: 'World & Maps',
  order: 90,
  valueNode: { id: 'logic_map_ref', subgroup: 'maps', icon: 'Map' }
})
