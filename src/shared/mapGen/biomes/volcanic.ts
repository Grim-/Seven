import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'volcanic',
  label: 'Volcanic',
  description: 'Black rock and ash, lava where it is hottest or along rivers, scorched earth on the lower slopes.',
  edge: 'sea_water',
  code: 5,
  order: 40,
  rules: [
    { id: 'sea', label: 'Sea', material: 'sea_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Shallows', material: 'deep_water', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Black sand', material: 'dark_earth', when: [{ band: 'beach' }] },
    { id: 'lava_flow', label: 'Lava flow', material: 'lava', when: [{ field: 'water', gte: 65 }] },
    { id: 'lava_pools', label: 'Lava pools', material: 'lava', when: [{ field: 'temperature', gte: 0.9 }] },
    { id: 'flow_edge', label: 'Cooled flow', material: 'dark_rock', when: [{ field: 'water', gt: 0 }] },
    { id: 'peaks', label: 'Peaks', material: 'dark_rock', when: [{ field: 'height', gt: 12 }] },
    { id: 'slopes', label: 'Slopes', material: 'rock', when: [{ field: 'height', gt: 7 }] },
    { id: 'path', label: 'Paths', material: 'gravel', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'ground', label: 'Ash', material: 'cracked_earth', when: [] }
  ]
})
