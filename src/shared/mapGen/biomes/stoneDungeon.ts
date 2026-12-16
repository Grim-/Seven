import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'stone_dungeon',
  label: 'Stone Dungeon',
  description: 'Stone floor wherever the floor field is set, solid cave wall everywhere else.',
  edge: 'cave_wall',
  code: 4,
  order: 100,
  rules: [
    { id: 'floor', label: 'Floor', material: 'stone_floor', when: [{ field: 'floor', gte: 0.5 }] },
    { id: 'wall', label: 'Wall', material: 'cave_wall', when: [] }
  ]
})
