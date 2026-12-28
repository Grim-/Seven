import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'pit',
  label: 'Earthen Pit',
  description: 'Deep earthen sinkhole or pitfall. Blocks walking.',
  tags: ['solid'],
  collision: 'when_allowed',
  code: 39,
  color: [0.2, 0.13, 0.08, 1],
  order: 525
})
