import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'bog',
  label: 'Bog Water',
  description: 'Swamp and mire water, slow but wadeable.',
  tags: ['liquid'],
  code: 6,
  color: [0.3, 0.35, 0.22, 1],
  order: 60
})
