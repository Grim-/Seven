import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'tundra',
  label: 'Tundra',
  description: 'Snowfields, frozen rivers and pale peaks, with dry grass where it is warmer.',
  edge: 'sea_water',
  code: 3,
  order: 30,
  rules: [
    { id: 'sea', label: 'Sea', material: 'sea_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Shallows', material: 'ice', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Shore', material: 'gravel', when: [{ band: 'beach' }] },
    { id: 'river', label: 'River', material: 'ice', when: [{ field: 'water', gte: 85 }] },
    { id: 'river_bank', label: 'River bank', material: 'ice', when: [{ field: 'water', gte: 65 }] },
    { id: 'river_edge', label: 'River edge', material: 'snow', when: [{ field: 'water', gt: 0 }] },
    { id: 'peaks', label: 'Peaks', material: 'pale_rock', when: [{ field: 'height', gt: 18 }] },
    { id: 'highlands', label: 'Highlands', material: 'deep_snow', when: [{ field: 'height', gt: 12 }] },
    { id: 'foothills', label: 'Foothills', material: 'slate', when: [{ field: 'height', gt: 7 }] },
    { id: 'path', label: 'Paths', material: 'gravel', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'thaw', label: 'Thaw', material: 'dry_grass', when: [{ field: 'temperature', gte: 0.6 }] },
    { id: 'slush', label: 'Melting ice', material: 'slush', when: [{ field: 'temperature', gte: 0.35 }] },
    { id: 'ground', label: 'Ground', material: 'snow', when: [] }
  ]
})
