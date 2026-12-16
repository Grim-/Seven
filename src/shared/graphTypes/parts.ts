import { biomeOfCode, materialOfCode, type MapGenMaterialDef } from '../extensions/mapGen/materials'
import { tileCodeOf } from './biomes'
import { graphTypeRegistry, type PortType } from './types'
import { codesComp, gridOf, isGrid, mapComp, numberValue, rankOfValue, type Comp, type GraphValue, type MapValue } from './values'

/** A part of a value, and the type it comes out as. */
export interface ValuePart {
  id: string
  type: PortType
}

/** Collections and categories are named apart from channels: `shapes:rooms`, `class:coast`. */
export const SHAPES_PART = 'shapes:'
export const CLASS_PART = 'class:'

const TILE_PROPS: Record<string, (m: MapGenMaterialDef | undefined) => number> = {
  id: (m) => m?.code ?? 0,
  walkable: (m) => (m?.tags.includes('walkable') ? 1 : 0),
  moveCost: (m) => m?.moveCost ?? 1,
  heat: (m) => m?.heat ?? 0
}

const ruleIdsOf = (code: number) => biomeOfCode(code)?.rules.map((r) => r.id) ?? []

/** The Biome codes a lane holds. */
function codesIn(comp: Comp): number[] {
  if (!isGrid(comp)) return [Math.round(comp)]
  return [...new Set(Array.from(comp.values, Math.round))]
}

/** The parts a value unfolds into: lanes and reductions, a Tile's properties, a Biome's rules, a Map's channels and shapes. */
export function valueParts(value: GraphValue): ValuePart[] {
  const rank = rankOfValue(value)
  const at = (type: string, r = rank): PortType => ({ type, rank: r })
  if (value.kind === 'number') {
    const def = graphTypeRegistry.get(value.type)
    return [...(def?.parts ?? []), ...(def?.reductions ?? [])].map((id) => ({ id, type: at('float') }))
  }
  if (value.kind === 'tile' || value.kind === 'biome') {
    const unfolds = graphTypeRegistry.get(value.kind)?.unfolds ?? []
    const parts = unfolds.map((u) => ({ id: u.id, type: at(u.type) }))
    if (value.kind === 'tile') return parts
    const rules = [...new Set(codesIn(value.id).flatMap(ruleIdsOf))]
    return [...parts, ...rules.map((id) => ({ id: `rule:${id}`, type: at('tile') }))]
  }
  if (value.kind === 'map') {
    const { map } = value
    return [
      ...Object.keys(map.channels).map((id) => ({ id, type: at('float', 'field') })),
      { id: 'tiles', type: at('tile', 'field') },
      { id: 'biome', type: at('biome', 'field') },
      ...Object.keys(map.collections).map((id) => ({ id: `${SHAPES_PART}${id}`, type: at('shapes', 'value') })),
      ...Object.keys(map.categories).map((id) => ({ id: `${CLASS_PART}${id}`, type: at('int', 'field') }))
    ]
  }
  return []
}

function lanePart(value: Extract<GraphValue, { kind: 'number' }>, part: string): GraphValue | null {
  const def = graphTypeRegistry.get(value.type)
  const lane = def?.parts?.indexOf(part) ?? -1
  if (lane >= 0) return numberValue('float', [value.lanes[lane] ?? 0])
  const lanes = value.lanes
  const combine = (fn: (vs: number[]) => number): Comp => {
    const grid = lanes.find(isGrid)
    if (!grid) return fn(lanes.map((c) => c as number))
    const out = new Float32Array(grid.values.length)
    for (let i = 0; i < out.length; i++) out[i] = fn(lanes.map((c) => (isGrid(c) ? c.values[i] ?? 0 : c)))
    return gridOf(grid.width, grid.height, out)
  }
  if (part === 'length') return numberValue('float', [combine((vs) => Math.hypot(...vs))])
  if (part === 'avg') return numberValue('float', [combine((vs) => vs.reduce((a, b) => a + b, 0) / (vs.length || 1))])
  if (part === 'lum') return numberValue('float', [combine(([r = 0, g = 0, b = 0]) => 0.2126 * r + 0.7152 * g + 0.0722 * b)])
  return null
}

function tilePart(code: Comp, part: string): GraphValue | null {
  const prop = TILE_PROPS[part]
  const type = graphTypeRegistry.get('tile')?.unfolds?.find((u) => u.id === part)?.type
  if (prop && type) return numberValue(type, [mapComp(code, (c) => prop(materialOfCode(Math.round(c))))])
  if (part !== 'color') return null
  const lane = (k: number) => mapComp(code, (c) => materialOfCode(Math.round(c))?.color[k] ?? 0)
  return numberValue('color', [lane(0), lane(1), lane(2), lane(3)])
}

function biomePart(value: Extract<GraphValue, { kind: 'biome' }>, part: string): GraphValue | null {
  if (part === 'id') return numberValue('int', [value.id])
  if (part === 'main') return { kind: 'tile', code: value.main }
  if (!part.startsWith('rule:')) return null
  const ruleId = part.slice('rule:'.length)
  const tileOfRule = (c: number) => {
    const rule = biomeOfCode(Math.round(c))?.rules.find((r) => r.id === ruleId)
    return rule ? tileCodeOf(rule.material) : 0
  }
  return { kind: 'tile', code: mapComp(value.id, tileOfRule) }
}

function mapPart(map: MapValue, part: string): GraphValue | null {
  const { width, height } = map
  if (part === 'tiles') return { kind: 'tile', code: codesComp(width, height, map.tiles) }
  if (part === 'biome') return { kind: 'biome', id: codesComp(width, height, map.biome.id), main: codesComp(width, height, map.biome.main) }
  if (part.startsWith(SHAPES_PART)) {
    const shapes = map.collections[part.slice(SHAPES_PART.length)]
    return shapes ? { kind: 'shapes', shapes } : null
  }
  if (part.startsWith(CLASS_PART)) {
    const codes = map.categories[part.slice(CLASS_PART.length)]
    return codes ? numberValue('int', [codesComp(width, height, codes)]) : null
  }
  const channel = map.channels[part]
  return channel ? numberValue('float', [gridOf(width, height, channel)]) : null
}

/** One part of a value (`x`, `length`, `walkable`, `rule:sea`, `temperature`, `shapes:rooms`…), else null. */
export function valuePart(value: GraphValue, part: string): GraphValue | null {
  if (value.kind === 'number') return lanePart(value, part)
  if (value.kind === 'tile') return tilePart(value.code, part)
  if (value.kind === 'biome') return biomePart(value, part)
  if (value.kind === 'map') return mapPart(value.map, part)
  return null
}
