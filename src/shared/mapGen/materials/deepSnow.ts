import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'deep_snow',
  label: 'Deep Snow',
  description: 'Drifted alpine snowpack.',
  tags: ['walkable'],
  match: ['Snow_2', 'Snow_1'],
  code: 24,
  color: [0.85, 0.9, 0.96, 1],
  order: 410
})
