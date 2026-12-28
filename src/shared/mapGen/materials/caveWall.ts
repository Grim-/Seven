import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'cave_wall',
  label: 'Cave Wall',
  description: 'Solid rock wall. Blocks walking.',
  tags: ['solid'],
  collision: 'when_allowed',
  code: 27,
  color: [0.15, 0.14, 0.14, 1],
  order: 510
})
