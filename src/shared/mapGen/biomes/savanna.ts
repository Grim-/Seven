import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'savanna',
  label: 'Savanna',
  description: 'Dry grassland with green watering holes where it is wet, cracked earth in the heat, rocky kopjes.',
  edge: 'sea_water',
  code: 8,
  order: 70,
  rules: [
    { id: 'sea', label: 'Sea', material: 'sea_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Shallows', material: 'shallows_sand', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Beach', material: 'sand', when: [{ band: 'beach' }] },
    { id: 'river', label: 'River', material: 'fresh_water', when: [{ field: 'water', gte: 85 }] },
    { id: 'river_bank', label: 'River bank', material: 'shallows_mud', when: [{ field: 'water', gte: 65 }] },
    { id: 'river_edge', label: 'River edge', material: 'grass', when: [{ field: 'water', gt: 0 }] },
    { id: 'kopjes', label: 'Kopjes', material: 'rock', when: [{ field: 'height', gt: 14 }] },
    { id: 'path', label: 'Paths', material: 'dirt', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'oasis', label: 'Watering holes', material: 'grass', when: [{ field: 'moisture', gte: 0.75 }] },
    { id: 'scorched', label: 'Scorched', material: 'cracked_earth', when: [{ field: 'temperature', gte: 0.85 }] },
    { id: 'ground', label: 'Dry grass', material: 'dry_grass', when: [] }
  ]
})
