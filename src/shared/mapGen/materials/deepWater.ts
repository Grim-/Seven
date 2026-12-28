import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'deep_water',
  label: 'Deep Water',
  description: 'Deep lake or channel water. Blocks walking.',
  tags: ['liquid'],
  collision: 'when_allowed',
  code: 2,
  color: [0.06, 0.2, 0.4, 1],
  order: 20
})
