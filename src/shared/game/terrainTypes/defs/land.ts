import { registerTerrainType } from '../registry'

registerTerrainType({
  id: 'land',
  order: 10,
  label: 'Land',
  description: 'Solid ground.',
  group: 'land'
})
