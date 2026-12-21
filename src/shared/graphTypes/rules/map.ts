import { valuePart } from '../parts'
import { registerGraphConversion, type ConversionOutcome, type PortType } from '../types'
import { gridOf, numberValue, type GraphValue, type MapValue } from '../values'

/** What a Map gives a port of each type. */
const MAP_PARTS: Record<string, (to: PortType) => ConversionOutcome> = {
  float: () => ({ result: { type: 'float' }, step: "the Map's main channel (unfold the Map to pick another)" }),
  tile: () => ({ result: { type: 'tile' }, step: "the Map's tiles" }),
  biome: () => ({ result: { type: 'biome' }, step: "the Map's biomes" })
}

/** The part a Map gives whole as each type; with none set, an empty one, said. */
const WHOLE_PART: Record<string, (map: MapValue, issues: string[]) => GraphValue> = {
  float(map, issues) {
    const part = map.primary ? valuePart({ kind: 'map', map }, map.primary) : null
    if (part) return part
    issues.push('This Map has no main channel: unfold it and pick one')
    return numberValue('float', [gridOf(map.width, map.height, new Float32Array(map.width * map.height))])
  },
  tile: (map) => valuePart({ kind: 'map', map }, 'tiles')!,
  biome: (map) => valuePart({ kind: 'map', map }, 'biome')!
}

registerGraphConversion({
  id: 'map_parts',
  order: 40,
  applies: (from, to) => from.type === 'map' && to.type !== 'map' && to.type !== 'poly',
  resolve(_from, to) {
    const part = MAP_PARTS[to.type]
    if (!part) return { reject: 'A Map gives its channels (Float), tiles or biomes: unfold it to pick one' }
    return part(to)
  },
  convert(value, _from, to, ctx) {
    if (value.kind !== 'map') return value
    return WHOLE_PART[to.type]?.(value.map, ctx.issues) ?? value
  }
})
