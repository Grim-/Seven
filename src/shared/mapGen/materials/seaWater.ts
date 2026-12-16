import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'sea_water',
  label: 'Sea Water',
  description: 'Open sea around the land. Blocks walking.',
  tags: ['liquid'],
  match: ['Water_Sea', 'Water_Deep', 'Water'],
  code: 1,
  color: [0.11, 0.32, 0.55, 1],
  order: 10
})
