import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'desert',
  label: 'Desert',
  description: 'Dunes and cracked clay, tan rock uplands, dry grass where moisture gathers.',
  edge: 'sea_water',
  code: 2,
  order: 20,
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
    { id: 'river_edge', label: 'River edge', material: 'cracked_earth', when: [{ field: 'water', gt: 0 }] },
    { id: 'peaks', label: 'Peaks', material: 'mudstone', when: [{ field: 'height', gt: 18 }] },
    { id: 'mesas', label: 'Mesas', material: 'stone', when: [{ field: 'height', gt: 12 }] },
    { id: 'badlands', label: 'Badlands', material: 'cracked_earth', when: [{ field: 'height', gt: 7 }] },
    { id: 'path', label: 'Paths', material: 'gravel', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'oasis', label: 'Oasis', material: 'dry_grass', when: [{ field: 'moisture', gte: 0.75 }] },
    { id: 'snow_cover', label: 'Snow cover', material: 'snow', when: [{ field: 'temperature', lt: 0 }] },
    { id: 'ground', label: 'Ground', material: 'sand', when: [] }
  ]
})
