import { registerRefType } from '../refType'

registerRefType({
  id: 'world',
  label: 'World',
  tone: 'ok',
  family: 'World & Maps',
  order: 95,
  tagged: true,
  valueNode: { id: 'logic_world_ref', subgroup: 'world', icon: 'Globe' }
})
