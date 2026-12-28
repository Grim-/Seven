import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'soil',
  label: 'Soil',
  description: 'Fertile dark tilled soil for farmland, gardens, and valley floors.',
  tags: [],
  code: 30,
  color: [0.36, 0.25, 0.16, 1],
  order: 118
})
