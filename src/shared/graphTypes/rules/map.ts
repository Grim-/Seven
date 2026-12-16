import { SHAPES_PART, valuePart } from '../parts'
import { registerGraphConversion, type ConversionOutcome, type PortType } from '../types'
import { gridOf, numberValue, type GraphValue, type MapValue } from '../values'

/** What a Map gives a port of each type, when the port takes one per cell. */
const MAP_PARTS: Record<string, (to: PortType) => ConversionOutcome> = {
  float: () => ({ result: { type: 'float', rank: 'field' }, step: "the Map's main channel (unfold the Map to pick another)", spatial: true }),
  tile: () => ({ result: { type: 'tile', rank: 'field' }, step: "the Map's tiles", spatial: true }),
  shapes: () => ({ result: { type: 'shapes', rank: 'value' }, step: "the Map's main shapes (unfold the Map to pick others)", spatial: true })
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
  shapes(map, issues) {
    const part = map.primaryCollection ? valuePart({ kind: 'map', map }, `${SHAPES_PART}${map.primaryCollection}`) : null
    if (part) return part
    issues.push('This Map has no main shapes: unfold it and pick some')
    return { kind: 'shapes', shapes: { width: map.width, height: map.height, items: [], index: new Int32Array(map.width * map.height) } }
  }
}

registerGraphConversion({
  id: 'map_parts',
  order: 40,
  applies: (from, to) => from.type === 'map' && to.type !== 'map' && to.type !== 'poly',
  resolve(_from, to) {
    const part = MAP_PARTS[to.type]
    if (!part) return { reject: 'A Map gives its channels (Float), tiles or shapes: unfold it to pick one' }
    if (to.rank === 'value' && to.type !== 'shapes') return { reject: 'A Map is per cell: pick one cell with Sample At, or wire into a per-cell port' }
    return part(to)
  },
  convert(value, _from, to, ctx) {
    if (value.kind !== 'map') return value
    return WHOLE_PART[to.type]?.(value.map, ctx.issues) ?? value
  }
})
