import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'sunlit_grass',
  label: 'Sunlit Grass',
  description: 'Bright clearing or highland grass.',
  tags: ['walkable'],
  match: ['Grass_Light', 'Grass'],
  code: 15,
  color: [0.52, 0.72, 0.3, 1],
  order: 220
})
