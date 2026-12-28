import { registerTerrainType } from '../registry'

registerTerrainType({
  id: 'water',
  order: 20,
  label: 'Water',
  description: 'Open water.',
  group: 'water'
})
