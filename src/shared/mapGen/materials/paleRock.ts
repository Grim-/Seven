import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'pale_rock',
  label: 'Pale Rock',
  description: 'Chalk or limestone cliffs.',
  tags: ['walkable'],
  match: ['Rock_White', 'Stone_White'],
  code: 22,
  color: [0.72, 0.71, 0.68, 1],
  order: 350
})
