import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'toxic_water',
  label: 'Toxic Water',
  description: 'Acidic, mossy, or poisoned swamp water. Blocks walking.',
  tags: ['liquid'],
  collision: 'when_allowed',
  code: 33,
  color: [0.22, 0.56, 0.24, 1],
  order: 62
})
