import { cloneMap, compOver, rederiveTiles, registerPartWriter, type PortType } from '@shared/graphTypes'
import { mapGenBiomeRegistry } from '@shared/extensions/mapGen/materials'

const CHANNEL: PortType = { type: 'float', rank: 'field' }
/** Map parts that are not channels: they are read off a Map, never written through a channel socket. */
const NOT_CHANNELS = new Set(['tiles', 'biome'])
const isChannel = (part: string) => !NOT_CHANNELS.has(part) && !part.includes(':')

/** The channels the registered Biomes read (temperature, moisture, height, water…), so they can be written before a map has them. */
const biomeChannels = () => [...new Set(mapGenBiomeRegistry.list().flatMap((b) => b.rules.flatMap((r) => r.when.flatMap((c) => ('field' in c ? [c.field] : [])))))]

/**
 * A Map input written channel by channel: wire any Float (one value or one per cell) into a channel part
 * (`map.temperature`) and that channel becomes it; every Tile is worked out again from its Biome. Only
 * that channel changes: writing `land` leaves the coast as it was (Coast & Edge Pass rebuilds it).
 * Offered: the channels of the map reaching the input, `land`, and every channel a registered Biome reads.
 */
registerPartWriter({
  id: 'map',
  parts(_spec, whole) {
    const own = whole?.kind === 'map' ? Object.keys(whole.map.channels) : []
    return [...new Set(['land', ...own, ...biomeChannels()])].map((part) => ({ part, label: part, type: CHANNEL }))
  },
  partType: (_spec, part) => (isChannel(part) ? CHANNEL : null),
  write(whole, part, value) {
    if (whole?.kind !== 'map') return { reason: 'Wire a Map into this input first' }
    if (!isChannel(part)) return { reason: `“${part}” is not a channel` }
    if (value.kind !== 'number') return { reason: 'A channel takes a number' }
    const { width, height } = whole.map
    const out = cloneMap(whole.map)
    const grid = Float32Array.from(compOver(value.lanes[0], width, height))
    out.channels[part] = grid
    return { kind: 'map', map: rederiveTiles(out) }
  }
})
