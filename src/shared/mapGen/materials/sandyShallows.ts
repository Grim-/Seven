import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'shallows_sand',
  label: 'Sandy Shallows',
  description: 'Shallow wadeable water over sand, along beaches.',
  tags: ['liquid', 'walkable'],
  match: ['Water_Shallows_Sand', 'Water_Shallows_Dirt'],
  code: 4,
  color: [0.45, 0.65, 0.7, 1],
  order: 40
})
