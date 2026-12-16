import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'rock',
  label: 'Rock',
  description: 'Gray mountain bedrock.',
  tags: ['walkable'],
  match: ['Rock_Gray', 'Rock_Dark'],
  code: 20,
  color: [0.42, 0.4, 0.38, 1],
  order: 330
})
