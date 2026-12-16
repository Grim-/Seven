import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'mudstone',
  label: 'Mudstone',
  description: 'Brown highland ridge rock.',
  tags: ['walkable'],
  match: ['Mudstone_Brown', 'Mudstone_Gray'],
  code: 19,
  color: [0.45, 0.4, 0.35, 1],
  order: 320
})
