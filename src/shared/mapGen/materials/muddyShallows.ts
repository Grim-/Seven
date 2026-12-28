import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'shallows_mud',
  label: 'Muddy Shallows',
  description: 'Shallow wadeable water over mud, along river banks.',
  tags: ['liquid'],
  code: 5,
  color: [0.35, 0.45, 0.38, 1],
  order: 50
})
