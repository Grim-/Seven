import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'jungle',
  label: 'Jungle',
  description: 'Dense forest floor, muddy rivers, sunlit clearings where it is drier, mossy rock on the heights.',
  edge: 'sea_water',
  code: 6,
  order: 50,
  rules: [
    { id: 'sea', label: 'Sea', material: 'sea_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Shallows', material: 'shallows_sand', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Beach', material: 'sand', when: [{ band: 'beach' }] },
    { id: 'river', label: 'River', material: 'fresh_water', when: [{ field: 'water', gte: 85 }] },
    { id: 'river_bank', label: 'River bank', material: 'shallows_mud', when: [{ field: 'water', gte: 65 }] },
    { id: 'river_edge', label: 'River edge', material: 'mud', when: [{ field: 'water', gt: 0 }] },
    { id: 'peaks', label: 'Limestone peaks', material: 'limestone', when: [{ field: 'height', gt: 16 }] },
    { id: 'highlands', label: 'Highlands', material: 'slate', when: [{ field: 'height', gt: 11 }] },
    { id: 'path', label: 'Root trails', material: 'root_earth', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'clearing', label: 'Clearings', material: 'grass', when: [{ field: 'moisture', lt: 0.3 }] },
    { id: 'ground', label: 'Jungle floor', material: 'forest_grass', when: [] }
  ]
})
