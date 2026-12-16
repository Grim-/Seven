import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'dark_earth',
  label: 'Dark Earth',
  description: 'Rich loam or scorched ground.',
  tags: ['walkable'],
  match: ['Dirt_Dark', 'Soil', 'Dirt_Brown'],
  code: 10,
  color: [0.32, 0.24, 0.16, 1],
  order: 120
})
