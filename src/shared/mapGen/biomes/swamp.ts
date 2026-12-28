import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'swamp',
  label: 'Swamp',
  description: 'Bog and murky shallows wherever it is wet or low, mud banks, dark earth on the few dry rises.',
  edge: 'deep_water',
  code: 7,
  order: 60,
  rules: [
    { id: 'sea', label: 'Deep water', material: 'deep_water', when: [{ band: 'sea' }] },
    { id: 'shallows', label: 'Murky shallows', material: 'shallows_mud', when: [{ band: 'shallows' }] },
    { id: 'beach', label: 'Mud flats', material: 'mud', when: [{ band: 'beach' }] },
    { id: 'frozen', label: 'Frozen bog', material: 'ice', when: [{ field: 'water', gt: 0 }, { field: 'temperature', lt: 0 }] },
    { id: 'river', label: 'Channel', material: 'shallows_mud', when: [{ field: 'water', gte: 65 }] },
    { id: 'river_edge', label: 'Channel edge', material: 'bog', when: [{ field: 'water', gt: 0 }] },
    { id: 'rises', label: 'Dry rises', material: 'dark_earth', when: [{ field: 'height', gt: 9 }] },
    { id: 'mossy_rises', label: 'Mossy rises', material: 'forest_grass', when: [{ field: 'height', gt: 5 }, { field: 'moisture', gte: 0.5 }] },
    { id: 'path', label: 'Boardwalks', material: 'dirt', when: [{ field: 'road', gte: 0.5 }] },
    { id: 'toxic_pools', label: 'Toxic pools', material: 'toxic_water', when: [{ field: 'moisture', gte: 0.8 }, { field: 'height', lt: 5 }] },
    { id: 'pools', label: 'Pools', material: 'bog', when: [{ field: 'moisture', gte: 0.65 }] },
    { id: 'ground', label: 'Mire', material: 'mud', when: [] }
  ]
})
