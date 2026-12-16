import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'grass',
  label: 'Grass',
  description: 'Temperate meadow grass.',
  tags: ['walkable'],
  match: ['Grass'],
  code: 13,
  color: [0.36, 0.62, 0.27, 1],
  order: 200
})
