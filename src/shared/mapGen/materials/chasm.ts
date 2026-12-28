import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'chasm',
  label: 'Chasm',
  description: 'Bottomless abyss or tectonic fissure. Blocks walking.',
  tags: ['solid'],
  collision: 'when_allowed',
  code: 38,
  color: [0.06, 0.06, 0.08, 1],
  order: 520
})
