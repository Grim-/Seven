import { registerLaneWriter } from '../partWriters'
import { registerGraphType, type GraphTypeDef } from '../types'
import { numberValue, type GraphValue } from '../values'

const LANE_REDUCTIONS = ['length', 'avg'] as const

/** `#rrggbb` / `#rrggbbaa` as 0..1 lanes (a colour control stores hex); null for anything else. */
function hexLanes(hex: string): number[] | null {
  const m = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim())
  if (!m) return null
  const lanes = (m[1].match(/../g) ?? []).map((h) => parseInt(h, 16) / 255)
  return lanes.length === 3 ? [...lanes, 1] : lanes
}

/**
 * A number type whose unwired port holds what its control stored: one number for every lane, or one per
 * lane. A type with named parts is written part by part (each part one lane).
 */
const register = (def: Omit<GraphTypeDef, 'inline'>) => {
  if (def.parts?.length) registerLaneWriter(def.id)
  return registerGraphType({
    ...def,
    inline(stored) {
      const lanes = def.lanes ?? 1
      const raw = typeof stored === 'boolean' ? (stored ? 1 : 0) : typeof stored === 'string' ? hexLanes(stored) : stored
      const list = Array.isArray(raw) ? raw : [raw]
      if (!list.length || !list.every((v) => typeof v === 'number' && Number.isFinite(v))) return null
      const nums = list as number[]
      return numberValue(def.domain === 'poly' ? 'float' : def.id, nums.length === 1 ? new Array<number>(lanes).fill(nums[0]) : nums.slice(0, lanes))
    },
    stored: def.stored ?? lanesStored
  })
}

/** One value's lanes as its control stores them: a number for one lane, else a list; null when it differs per cell. */
function lanesStored(value: GraphValue): unknown {
  if (value.kind !== 'number' || value.lanes.some((c) => typeof c !== 'number')) return null
  const nums = value.lanes as number[]
  return nums.length === 1 ? nums[0] : [...nums]
}

register({
  id: 'float',
  label: 'Float',
  domain: 'number',
  lanes: 1,
  fieldable: true,
  widget: 'scrub',
  tone: 'ok',
  order: 10,
  valueNode: { id: 'logic_float', label: 'Number', subgroup: 'basic', icon: 'Hash', default: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 } }
})
register({
  id: 'vec2',
  label: 'Vector2',
  domain: 'number',
  lanes: 2,
  parts: ['x', 'y'],
  reductions: LANE_REDUCTIONS,
  fieldable: true,
  widget: 'vector',
  tone: 'sky',
  order: 11,
  valueNode: { id: 'logic_vec2', subgroup: 'basic', icon: 'Move', default: numberValue('vec2', [0, 0]), span: { min: -500, max: 500, step: 1 } }
})
register({
  id: 'vec3',
  label: 'Vector3',
  domain: 'number',
  lanes: 3,
  parts: ['x', 'y', 'z'],
  reductions: LANE_REDUCTIONS,
  fieldable: true,
  widget: 'vector',
  tone: 'sky',
  order: 12,
  valueNode: { id: 'logic_vec3', subgroup: 'basic', icon: 'Box', default: numberValue('vec3', [0, 0, 0]), span: { min: -500, max: 500, step: 1 } }
})
register({ id: 'vec4', label: 'Vector4', domain: 'number', lanes: 4, parts: ['x', 'y', 'z', 'w'], reductions: LANE_REDUCTIONS, fieldable: true, widget: 'vector', tone: 'sky', order: 13 })
register({
  id: 'color',
  label: 'Color',
  domain: 'number',
  lanes: 4,
  parts: ['r', 'g', 'b', 'a'],
  reductions: ['lum', ...LANE_REDUCTIONS],
  viewOf: 'vec4',
  fieldable: true,
  widget: 'color',
  tone: 'purple',
  order: 14
})
register({
  id: 'int',
  label: 'Int',
  domain: 'number',
  lanes: 1,
  discrete: true,
  fieldable: true,
  widget: 'scrub',
  tone: 'teal',
  order: 15,
  valueNode: { id: 'logic_int', label: 'Whole Number', subgroup: 'basic', icon: 'Hash', default: numberValue('int', [0]), span: { min: -1000, max: 1000, step: 1 } }
})
register({
  id: 'bool',
  label: 'Bool',
  domain: 'number',
  lanes: 1,
  discrete: true,
  fieldable: true,
  widget: 'toggle',
  tone: 'pink',
  order: 16,
  valueNode: { id: 'logic_bool', label: 'True / False', subgroup: 'basic', icon: 'ToggleLeft', default: numberValue('bool', [1]) },
  stored: (value) => (value.kind === 'number' && typeof value.lanes[0] === 'number' ? value.lanes[0] > 0 : null)
})
register({ id: 'poly', label: 'Any Number or Map', domain: 'poly', fieldable: true, widget: 'scrub', tone: 'default', order: 17 })
/** Takes anything as it is: for nodes that only look at or pass on a value (Preview). */
register({ id: 'any', label: 'Anything', domain: 'poly', fieldable: true, widget: null, tone: 'default', order: 19 })
/** A math operand: like `poly`, but a Tile or Biome stays one (math picks between them) instead of becoming its code. */
register({ id: 'operand', label: 'Any Number, Tile, Biome or Map', domain: 'poly', fieldable: true, widget: 'scrub', tone: 'default', order: 18 })
