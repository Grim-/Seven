import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'basalt',
  label: 'Basalt',
  description: 'Black volcanic basalt and obsidian rock. Slows walking.',
  tags: ['solid'],
  code: 35,
  color: [0.16, 0.16, 0.19, 1],
  moveCost: 1.4,
  order: 355
})
