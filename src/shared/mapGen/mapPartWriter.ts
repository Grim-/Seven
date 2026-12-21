import { cloneMap, compAt, compOver, mapChannelIds, rederiveTiles, registerPartWriter, type PortType } from '@shared/graphTypes'

const CHANNEL: PortType = { type: 'float' }
const BIOME: PortType = { type: 'biome' }
/** Map parts that are not channels: `tiles` is read-only; `biome` writes Biome cells directly. */
const NOT_CHANNELS = new Set(['tiles', 'biome'])
const isChannel = (part: string) => !NOT_CHANNELS.has(part) && !part.includes(':')

/**
 * A Map input written part by part: wire any Float into a channel part (`map.temperature`) and that
 * channel becomes it, or wire a Biome into `map.biome` to paint non-empty biome cells onto the map;
 * every Tile is worked out again from its Biome.
 */
registerPartWriter({
  id: 'map',
  parts: (_spec, whole) => [
    ...mapChannelIds(whole?.kind === 'map' ? whole.map : null).map((part) => ({ part, label: part, type: CHANNEL })),
    { part: 'biome', label: 'biome', type: BIOME }
  ],
  partType: (_spec, part) => (part === 'biome' ? BIOME : isChannel(part) ? CHANNEL : null),
  write(whole, part, value) {
    if (whole?.kind !== 'map') return { reason: 'Wire a Map into this input first' }
    if (part === 'biome') {
      if (value.kind !== 'biome') return { reason: 'Biome part takes a Biome or Tile' }
      const out = cloneMap(whole.map)
      const { width } = out
      for (let i = 0; i < out.tiles.length; i++) {
        const id = Math.round(compAt(value.id, i, width))
        const main = Math.round(compAt(value.main, i, width))
        if (id === 0 && main === 0) continue
        out.biome.id[i] = id
        out.biome.main[i] = main
      }
      return { kind: 'map', map: rederiveTiles(out) }
    }
    if (!isChannel(part)) return { reason: `“${part}” is not a channel` }
    if (value.kind !== 'number') return { reason: 'A channel takes a number' }
    const { width, height } = whole.map
    const out = cloneMap(whole.map)
    const grid = Float32Array.from(compOver(value.lanes[0], width, height))
    out.channels[part] = grid
    return { kind: 'map', map: rederiveTiles(out) }
  }
})
