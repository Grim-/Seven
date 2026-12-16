import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'ice',
  label: 'Ice',
  description: 'Frozen water or glacier ice.',
  tags: ['walkable'],
  match: ['Ice', 'Ice_Melting'],
  code: 25,
  color: [0.7, 0.86, 0.95, 1],
  order: 420
})
