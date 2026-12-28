import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'gravel',
  label: 'Gravel',
  description: 'Loose pebbles and scree.',
  tags: [],
  code: 17,
  color: [0.55, 0.53, 0.5, 1],
  order: 300
})
