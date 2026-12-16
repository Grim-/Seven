import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'cracked_earth',
  label: 'Cracked Earth',
  description: 'Parched badlands clay.',
  tags: ['walkable'],
  match: ['Earth_Cracked', 'Dirt_Tan'],
  code: 12,
  color: [0.5, 0.32, 0.22, 1],
  order: 140
})
