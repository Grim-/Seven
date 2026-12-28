import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'magma_water',
  label: 'Magma Sea',
  description: 'Flowing molten magma that blends across coasts, soil, and water. Blocks walking.',
  tags: ['liquid', 'hot'],
  collision: 'when_allowed',
  code: 32,
  color: [0.92, 0.28, 0.06, 1],
  heat: 1,
  order: 72
})
