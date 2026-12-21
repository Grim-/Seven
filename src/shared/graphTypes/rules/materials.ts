import { biomeTileAt } from '../biomes'
import { registerGraphConversion } from '../types'
import { compAt, gridOf, isGrid, mapComp, valueSize } from '../values'

registerGraphConversion({
  id: 'tile_to_biome',
  order: 20,
  applies: (from, to) => from.type === 'tile' && to.type === 'biome',
  resolve: () => ({ result: { type: 'biome' }, step: 'a Biome that is this Tile everywhere' }),
  convert: (value) => (value.kind === 'tile' ? { kind: 'biome', id: mapComp(value.code, () => 0), main: value.code } : value)
})

registerGraphConversion({
  id: 'biome_to_tile',
  order: 20,
  applies: (from, to) => from.type === 'biome' && to.type === 'tile',
  resolve: () => ({ result: { type: 'tile' }, step: "the Biome's Tile (per cell when on a Map, else its main Tile)" }),
  convert(value, _from, _to, ctx) {
    if (value.kind !== 'biome') return value
    if (!ctx.map && !isGrid(value.id)) return { kind: 'tile', code: value.main }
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
