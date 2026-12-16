import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'dark_rock',
  label: 'Dark Rock',
  description: 'Volcanic basalt or cavern stone.',
  tags: ['walkable'],
  match: ['Rock_Dark', 'Rock_Black', 'Rock_Gray'],
  code: 21,
  color: [0.22, 0.21, 0.22, 1],
  order: 340
})
