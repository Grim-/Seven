import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'slush',
  label: 'Melting Ice',
  description: 'Thawing ice and slush along frost boundaries. Slows walking.',
  tags: [],
  code: 31,
  color: [0.68, 0.82, 0.9, 1],
  moveCost: 1.3,
  order: 425
})
