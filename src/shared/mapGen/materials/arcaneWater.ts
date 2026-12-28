import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'arcane_water',
  label: 'Arcane Water',
  description: 'Corrupted, arcane, or void-touched water. Blocks walking.',
  tags: ['liquid'],
  collision: 'when_allowed',
  code: 34,
  color: [0.44, 0.22, 0.62, 1],
  order: 64
})
