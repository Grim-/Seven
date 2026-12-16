import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'stone_floor',
  label: 'Stone Floor',
  description: 'Walkable dungeon chamber floor.',
  tags: ['walkable'],
  match: ['Stone_Tan', 'Stone_White'],
  code: 26,
  color: [0.6, 0.58, 0.55, 1],
  order: 500
})
