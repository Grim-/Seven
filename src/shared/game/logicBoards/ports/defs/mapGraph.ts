import { registerRefType } from '../refType'

registerRefType({
  id: 'mapGraph',
  label: 'Map Recipe',
  tone: 'ok',
  family: 'World & Maps',
  order: 91,
  names: 'mapgraph',
  valueNode: { id: 'logic_map_graph_ref', label: 'Map Recipe', subgroup: 'maps', icon: 'Network' }
})
