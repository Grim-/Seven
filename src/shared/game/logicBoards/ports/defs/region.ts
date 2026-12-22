import { registerRefType } from '../refType'

registerRefType({
  id: 'region',
  label: 'Region',
  tone: 'ok',
  order: 94,
  valueNode: { id: 'logic_region_ref', subgroup: 'world', icon: 'Globe2' }
})
