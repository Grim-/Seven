import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'none',
  label: 'None',
  description: 'No biome: every cell is Empty. Code 0: what an unknown code reads as.',
  edge: 'empty',
  code: 0,
  order: 0,
  rules: [{ id: 'ground', label: 'Ground', material: 'empty', when: [] }]
})
