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
    { id: 'sea', label: 'Sea', material: 'sea_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Shallows', material: 'shallows_sand', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Beach', material: 'sand', when: [{ band: 'beach' }] },
    { id: 'river', label: 'River', material: 'fresh_water', when: [{ field: 'water', gte: 85 }] },
    { id: 'river_bank', label: 'River bank', material: 'shallows_mud', when: [{ field: 'water', gte: 65 }] },
    { id: 'river_edge', label: 'River edge', material: 'dirt', when: [{ field: 'water', gt: 0 }] },
    { id: 'peaks', label: 'Peaks', material: 'rock', when: [{ field: 'height', gt: 18 }] },
    { id: 'highlands', label: 'Highlands', material: 'mudstone', when: [{ field: 'height', gt: 12 }] },
    { id: 'foothills', label: 'Foothills', material: 'stone', when: [{ field: 'height', gt: 7 }] },
    { id: 'path', label: 'Paths', material: 'dirt', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'snow_cover', label: 'Snow cover', material: 'snow', when: [{ field: 'temperature', lt: 0 }] },
    { id: 'ground', label: 'Ground', material: 'grass', when: [] }
  ]
})
