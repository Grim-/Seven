import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'lava_cave',
  label: 'Lava Cave',
  description: 'Scorched floor wherever the floor field is set, lava where it is hottest, dark rock walls.',
  edge: 'dark_rock',
  code: 10,
  order: 120,
  rules: [
    { id: 'lava', label: 'Lava', material: 'lava', when: [{ field: 'floor', gte: 0.5 }, { field: 'temperature', gte: 0.85 }] },
    { id: 'floor', label: 'Scorched floor', material: 'cracked_earth', when: [{ field: 'floor', gte: 0.5 }] },
    { id: 'wall', label: 'Wall', material: 'dark_rock', when: [] }
  ]
})
