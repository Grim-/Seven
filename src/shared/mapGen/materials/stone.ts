import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'stone',
  label: 'Stone',
  description: 'Warm weathered stone of the foothills.',
  tags: ['walkable'],
  match: ['Stone_Tan', 'Stone_White'],
  code: 18,
  color: [0.5, 0.5, 0.52, 1],
  order: 310
})
