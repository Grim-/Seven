import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'snow',
  label: 'Snow',
  description: 'Fresh winter snow.',
  tags: ['walkable'],
  match: ['Snow_1', 'Snow_2'],
  code: 23,
  color: [0.93, 0.95, 0.97, 1],
  order: 400
})
