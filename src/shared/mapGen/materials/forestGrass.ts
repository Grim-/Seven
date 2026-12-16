import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'forest_grass',
  label: 'Forest Grass',
  description: 'Deep shaded woodland grass.',
  tags: ['walkable'],
  match: ['Grass_Dark', 'Grass'],
  code: 14,
  color: [0.2, 0.45, 0.2, 1],
  order: 210
})
