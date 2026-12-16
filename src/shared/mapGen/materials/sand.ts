import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'sand',
  label: 'Sand',
  description: 'Beach sand or desert dunes.',
  tags: ['walkable'],
  match: ['Sand'],
  code: 8,
  color: [0.86, 0.78, 0.55, 1],
  order: 100
})
