import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'slate',
  label: 'Slate',
  description: 'Weathered gray highland shale and mudstone.',
  tags: ['solid'],
  code: 37,
  color: [0.46, 0.48, 0.5, 1],
  order: 325
})
