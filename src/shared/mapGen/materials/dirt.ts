import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'dirt',
  label: 'Dirt',
  description: 'Packed earth: paths, trails and river edges.',
  tags: [],
  code: 9,
  color: [0.55, 0.4, 0.26, 1],
  order: 110
})
