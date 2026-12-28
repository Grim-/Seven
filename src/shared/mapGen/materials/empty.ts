import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'empty',
  label: 'Empty',
  description: 'No tile at all. Code 0: what an unknown code reads as.',
  tags: [],
  collision: 'never',
  code: 0,
  color: [0, 0, 0, 0],
  order: 0
})
