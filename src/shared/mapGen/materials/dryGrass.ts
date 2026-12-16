import { registerMapGenMaterial } from '@shared/extensions/mapGen/materials'

registerMapGenMaterial({
  id: 'dry_grass',
  label: 'Dry Grass',
  description: 'Withered steppe or autumn turf.',
  tags: ['walkable'],
  match: ['Grass_Dead', 'Grass'],
  code: 16,
  color: [0.66, 0.64, 0.36, 1],
  order: 230
})
