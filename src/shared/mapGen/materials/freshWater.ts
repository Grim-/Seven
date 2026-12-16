import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'fresh_water',
  label: 'Fresh Water',
  description: 'River or pond water. Blocks walking.',
  tags: ['liquid'],
  match: ['Water', 'Water_Deep'],
  code: 3,
  color: [0.2, 0.5, 0.75, 1],
  order: 30
})
