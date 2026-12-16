import { domainOf, registerGraphConversion } from '../types'
import { numberValue } from '../values'

registerGraphConversion({
  id: 'poly',
  order: 5,
  applies: (from, to) => to.type === 'poly' && from.type !== 'poly',
  resolve(from) {
    const domain = domainOf(from.type)
    if (domain === 'number') return { result: { type: from.type, rank: from.rank } }
    if (domain === 'tile' || domain === 'biome') return { result: { type: 'int', rank: from.rank }, step: 'its code' }
    if (domain === 'map') {
      return {
        result: { type: 'map', rank: 'value' },
        step: "works the Map's continuous channels; tiles, biomes and shapes are kept",
        spatial: true
      }
    }
    return { reject: 'Math takes numbers, Tiles, Biomes or a Map' }
  },
  convert(value) {
    if (value.kind === 'tile') return numberValue('int', [value.code])
    if (value.kind === 'biome') return numberValue('int', [value.id])
    return value
  }
})

registerGraphConversion({
  id: 'any',
  order: 4,
  applies: (from, to) => to.type === 'any' && from.type !== 'any',
  resolve: (from) => ({ result: { type: from.type, rank: from.rank } }),
  convert: (value) => value
})

registerGraphConversion({
  id: 'operand',
  order: 5,
  applies: (from, to) => to.type === 'operand' && from.type !== 'operand',
  resolve(from) {
    const domain = domainOf(from.type)
    if (domain === 'number' || domain === 'tile' || domain === 'biome' || domain === 'poly') return { result: { type: from.type, rank: from.rank } }
    if (domain === 'map') return { result: { type: 'map', rank: 'value' }, step: "works the Map's continuous channels and picks its Biomes", spatial: true }
    return { reject: 'Math takes numbers, Tiles, Biomes or a Map' }
  },
  convert: (value) => value
})
