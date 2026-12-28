import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'temperate',
  label: 'Temperate',
  description: 'Sea, sandy coasts, grassland, rivers and rocky uplands. Matches the classic generator bands.',
  edge: 'sea_water',
  code: 1,
  order: 10,
  rules: [
    { id: 'frozen_sea', label: 'Frozen sea', material: 'ice', when: [{ band: 'sea' }, { field: 'temperature', lt: -0.25 }] },
    { id: 'frozen_shallows', label: 'Frozen shallows', material: 'ice', when: [{ band: 'shallows' }, { field: 'temperature', lt: 0 }] },
    { id: 'frozen_river', label: 'Frozen river', material: 'ice', when: [{ field: 'water', gte: 65 }, { field: 'temperature', lt: 0 }] },
    { id: 'snowed_beach', label: 'Snowed beach', material: 'snow', when: [{ band: 'beach' }, { field: 'temperature', lt: 0 }] },
    { id: 'deep_sea', label: 'Deep sea', material: 'deep_water', when: [{ band: 'sea' }, { field: 'height', lt: -6 }] },
    { id: 'sea', label: 'Sea', material: 'sea_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Shallows', material: 'shallows_sand', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Beach', material: 'sand', when: [{ band: 'beach' }] },
    { id: 'river', label: 'River', material: 'fresh_water', when: [{ field: 'water', gte: 85 }] },
    { id: 'river_bank', label: 'River bank', material: 'shallows_mud', when: [{ field: 'water', gte: 65 }] },
    { id: 'river_edge', label: 'River edge', material: 'loam', when: [{ field: 'water', gt: 0 }] },
    { id: 'snow_peaks', label: 'Snow peaks', material: 'pale_rock', when: [{ field: 'height', gt: 18 }, { field: 'temperature', lt: 0.15 }] },
    { id: 'peaks', label: 'Peaks', material: 'rock', when: [{ field: 'height', gt: 18 }] },
    { id: 'highlands', label: 'Highlands', material: 'slate', when: [{ field: 'height', gt: 12 }] },
    { id: 'foothills', label: 'Foothills', material: 'stone', when: [{ field: 'height', gt: 7 }] },
    { id: 'path', label: 'Paths', material: 'dirt', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'deep_snow', label: 'Deep snow', material: 'deep_snow', when: [{ field: 'height', gt: 10 }, { field: 'temperature', lt: -0.35 }] },
    { id: 'snow_cover', label: 'Snow cover', material: 'snow', when: [{ field: 'temperature', lt: 0 }] },
    { id: 'ancient_woods', label: 'Rooted woods', material: 'root_earth', when: [{ field: 'height', gt: 5 }, { field: 'moisture', gte: 0.7 }] },
    { id: 'lush_forest', label: 'Lush forest', material: 'forest_grass', when: [{ field: 'moisture', gte: 0.65 }] },
    { id: 'dry_plains', label: 'Dry plains', material: 'dry_grass', when: [{ field: 'moisture', lt: 0.22 }] },
    { id: 'ground', label: 'Ground', material: 'grass', when: [] }
  ]
})
