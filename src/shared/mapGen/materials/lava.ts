import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'lava',
  label: 'Lava',
  description: 'Molten rock. Blocks walking.',
  tags: ['liquid', 'hot'],
  match: ['Lava', 'Water_Lava'],
  code: 7,
  color: [0.95, 0.35, 0.08, 1],
  heat: 1,
  order: 70
})
