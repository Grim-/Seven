import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'mud',
  label: 'Mud',
  description: 'Soggy marsh or road mud.',
  tags: [],
  code: 11,
  color: [0.4, 0.31, 0.2, 1],
  order: 130
})
