import { registerMapGenBiome } from '@shared/extensions/mapGen/materials'

registerMapGenBiome({
  id: 'ice_cave',
  label: 'Ice Cave',
  description: 'Ice floor wherever the floor field is set, snow where it is warmer, pale rock walls.',
  edge: 'pale_rock',
  code: 9,
  order: 110,
  rules: [
    { id: 'slush', label: 'Snow floor', material: 'snow', when: [{ field: 'floor', gte: 0.5 }, { field: 'temperature', gte: 0.5 }] },
    { id: 'floor', label: 'Ice floor', material: 'ice', when: [{ field: 'floor', gte: 0.5 }] },
    { id: 'wall', label: 'Wall', material: 'pale_rock', when: [] }
  ]
})
