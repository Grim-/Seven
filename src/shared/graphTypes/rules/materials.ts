import { biomeTileAt } from '../biomes'
import { registerGraphConversion } from '../types'
import { compAt, gridOf, mapComp, valueSize } from '../values'

registerGraphConversion({
  id: 'tile_to_biome',
  order: 20,
  applies: (from, to) => from.type === 'tile' && to.type === 'biome',
  resolve: (from) => ({ result: { type: 'biome', rank: from.rank }, step: 'a Biome that is this Tile everywhere' }),
  convert: (value) => (value.kind === 'tile' ? { kind: 'biome', id: mapComp(value.code, () => 0), main: value.code } : value)
})

registerGraphConversion({
  id: 'biome_to_tile',
  order: 20,
  applies: (from, to) => from.type === 'biome' && to.type === 'tile',
  resolve(from, to) {
    if (to.rank === 'value') return { result: { type: 'tile', rank: from.rank }, step: "the Biome's main Tile" }
    return { result: { type: 'tile', rank: 'field' }, step: "the Biome's Tile for each cell, from the cell's place and channels", spatial: true }
  },
  convert(value, _from, to, ctx) {
    if (value.kind !== 'biome') return value
    if (to.rank !== 'field') return { kind: 'tile', code: value.main }
    const size = ctx.map ?? valueSize(value) ?? ctx
    const { width, height } = size
    const reader = { map: ctx.map }
    const out = new Float32Array(width * height)
    for (let i = 0; i < out.length; i++) {
      out[i] = biomeTileAt(Math.round(compAt(value.id, i, width)), Math.round(compAt(value.main, i, width)), reader, i)
    }
    return { kind: 'tile', code: gridOf(width, height, out) }
  }
})
