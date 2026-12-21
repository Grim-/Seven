import { biomeOfCode, mapGenBiomeRegistry, materialOfCode, type MapGenMaterialDef } from '../extensions/mapGen/materials'
import { tileCodeOf } from './biomes'
import { graphTypeRegistry, type PortType } from './types'
import { codesComp, gridOf, isGrid, mapComp, numberValue, type Comp, type GraphValue, type MapValue } from './values'

/** A part of a value, and the type it comes out as. */
export interface ValuePart {
  id: string
  type: PortType
}

/** Categories are named apart from channels: `class:coast`. */
export const CLASS_PART = 'class:'

const TILE_PROPS: Record<string, (m: MapGenMaterialDef | undefined) => number> = {
  id: (m) => m?.code ?? 0,
  walkable: (m) => (m?.tags.includes('walkable') ? 1 : 0),
  liquid: (m) => (m?.tags.includes('liquid') ? 1 : 0),
  solid: (m) => (m?.tags.includes('solid') ? 1 : 0),
  empty: (m) => ((m?.code ?? 0) === 0 ? 1 : 0),
  moveCost: (m) => m?.moveCost ?? 1,
  heat: (m) => m?.heat ?? 0
}

const ruleIdsOf = (code: number) => biomeOfCode(code)?.rules.map((r) => r.id) ?? []

/**
 * A Map's channels as its sockets offer them, the same in and out: `land`, the channels it holds, and every
 * channel a registered Biome reads (temperature, moisture, height, water…), whether it holds them yet or not.
 */
export function mapChannelIds(map: MapValue | null): string[] {
  const biomeChannels = mapGenBiomeRegistry.list().flatMap((b) => b.rules.flatMap((r) => r.when.flatMap((c) => ('field' in c ? [c.field] : []))))
  return [...new Set(['land', ...(map ? Object.keys(map.channels) : []), ...biomeChannels])]
}

/** The Biome codes a lane holds. */
function codesIn(comp: Comp): number[] {
  if (!isGrid(comp)) return [Math.round(comp)]
  return [...new Set(Array.from(comp.values, Math.round))]
}

/** The parts a value unfolds into: lanes and reductions, a Tile's properties, a Biome's rules, a Map's channels and region ID grids. */
export function valueParts(value: GraphValue): ValuePart[] {
  const at = (type: string): PortType => ({ type })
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
    const channelIds = mapChannelIds(map)
    const collectionIds = Object.keys(map.collections).filter((id) => !channelIds.includes(id))
    return [
      ...channelIds.map((id) => ({ id, type: at('float') })),
      ...collectionIds.map((id) => ({ id, type: at('float') })),
      { id: 'tiles', type: at('tile') },
      { id: 'biome', type: at('biome') },
      ...Object.keys(map.categories).map((id) => ({ id: `${CLASS_PART}${id}`, type: at('int') }))
    ]
  }
  if (value.kind === 'damage' || value.kind === 'entity') {
    const unfolds = graphTypeRegistry.get(value.kind)?.unfolds ?? []
    return unfolds.map((u) => ({ id: u.id, type: at(u.type) }))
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
  if (part.startsWith(CLASS_PART)) {
    const codes = map.categories[part.slice(CLASS_PART.length)]
    return codes ? numberValue('int', [codesComp(width, height, codes)]) : null
  }
  const channel = map.channels[part]
  if (channel) return numberValue('float', [gridOf(width, height, channel)])
  const col = map.collections[part]
  return col ? numberValue('float', [gridOf(col.width, col.height, Float32Array.from(col.index))]) : null
}

/** One part of a value (`x`, `length`, `walkable`, `rule:sea`, `temperature`, `rooms`…), else null. */
export function valuePart(value: GraphValue, part: string): GraphValue | null {
  if (value.kind === 'number') return lanePart(value, part)
  if (value.kind === 'tile') return tilePart(value.code, part)
  if (value.kind === 'biome') return biomePart(value, part)
  if (value.kind === 'map') return mapPart(value.map, part)
  if (value.kind === 'damage') {
    if (part === 'amount') return numberValue('float', [value.amount])
    if (part === 'type') return { kind: 'ref', refType: 'damageType', id: value.damageType }
    return null
  }
  if (value.kind === 'entity') {
    if (part === 'id') return { kind: 'string', value: value.id }
    if (part === 'position') return numberValue('vec2', [value.position?.[0] ?? 0, value.position?.[1] ?? 0])
    if (part === 'hp') return numberValue('float', [value.hp ?? 0])
    if (part === 'maxHp') return numberValue('float', [value.maxHp ?? 0])
    return null
  }
  return null
}
