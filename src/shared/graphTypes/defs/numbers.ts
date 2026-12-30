import { registerLaneWriter } from '../partWriters'
import { registerGraphType, type GraphTypeDef } from '../types'
import { numberValue, type GraphValue } from '../values'
import { numberText } from '../valueText'

const LANE_REDUCTIONS = ['length', 'avg'] as const
const REDUCTION_LABELS = { length: 'Length', avg: 'Average' }
const XYZW_LABELS = { x: 'X', y: 'Y', z: 'Z', w: 'W', ...REDUCTION_LABELS }
const REDUCTION_HINTS = { length: 'Its length: the square root of the sum of its parts squared', avg: 'The average of its parts' }
const XYZW_HINTS = { x: 'Its first part (X)', y: 'Its second part (Y)', z: 'Its third part (Z)', w: 'Its fourth part (W)', ...REDUCTION_HINTS }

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
    stored: def.stored ?? lanesStored,
    describe:
      def.describe ?? ((value) => (value.kind === 'number' ? value.lanes.map((c) => (typeof c === 'number' ? numberText(c) : 'one per cell')).join(', ') : def.label))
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
  label: 'Number',
  domain: 'number',
  lanes: 1,
  fieldable: true,
  widget: 'scrub',
  tone: 'cyan',
  family: 'Numbers',
  order: 10,
  valueNode: { id: 'logic_float', label: 'Number', subgroup: 'basic', icon: 'Hash', default: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 } }
})
register({
  id: 'vec2',
  label: '2D Point',
  domain: 'number',
  lanes: 2,
  parts: ['x', 'y'],
  partLabels: XYZW_LABELS,
  partHints: XYZW_HINTS,
  reductions: LANE_REDUCTIONS,
  fieldable: true,
  widget: 'vector',
  tone: 'sky',
  family: 'Coordinates',
  order: 11,
  valueNode: { id: 'logic_vec2', label: '2D Point', subgroup: 'basic', icon: 'Move', default: numberValue('vec2', [0, 0]), span: { min: -500, max: 500, step: 1 } }
})
register({
  id: 'vec3',
  label: '3D Vector',
  domain: 'number',
  lanes: 3,
  parts: ['x', 'y', 'z'],
  partLabels: XYZW_LABELS,
  partHints: XYZW_HINTS,
  reductions: LANE_REDUCTIONS,
  fieldable: true,
  widget: 'vector',
  tone: 'sky',
  family: 'Coordinates',
  order: 12,
  valueNode: { id: 'logic_vec3', label: '3D Vector', subgroup: 'basic', icon: 'Box', default: numberValue('vec3', [0, 0, 0]), span: { min: -500, max: 500, step: 1 } }
})
register({
  id: 'vec4',
  label: '4D Vector',
  domain: 'number',
  lanes: 4,
  parts: ['x', 'y', 'z', 'w'],
  reductions: LANE_REDUCTIONS,
  partLabels: XYZW_LABELS,
  partHints: XYZW_HINTS,
  fieldable: true,
  widget: 'vector',
  tone: 'sky',
  family: 'Coordinates',
  order: 13
})
register({
  id: 'color',
  label: 'Color',
  domain: 'number',
  lanes: 4,
  parts: ['r', 'g', 'b', 'a'],
  partLabels: { r: 'Red', g: 'Green', b: 'Blue', a: 'Opacity', lum: 'Brightness', ...REDUCTION_LABELS },
  partHints: { r: 'Red, 0–1', g: 'Green, 0–1', b: 'Blue, 0–1', a: 'Alpha (opacity), 0–1', lum: 'Brightness as the eye sees it, 0–1', ...REDUCTION_HINTS },
  reductions: ['lum', ...LANE_REDUCTIONS],
  viewOf: 'vec4',
  fieldable: true,
  widget: 'color',
  tone: 'pink',
  family: 'Visuals & Curves',
  order: 14
})
register({
  id: 'int',
  label: 'Whole Number',
  domain: 'number',
  lanes: 1,
  discrete: true,
  fieldable: true,
  widget: 'scrub',
  tone: 'teal',
  family: 'Numbers',
  order: 15,
  valueNode: { id: 'logic_int', label: 'Whole Number', subgroup: 'basic', icon: 'Hash', default: numberValue('int', [0]), span: { min: -1000, max: 1000, step: 1 } }
})
register({
  id: 'bool',
  label: 'True / False',
  domain: 'number',
  lanes: 1,
  discrete: true,
  fieldable: true,
  widget: 'toggle',
  tone: 'amber',
  family: 'True / False',
  order: 16,
  valueNode: { id: 'logic_bool', label: 'True / False', subgroup: 'basic', icon: 'ToggleLeft', default: numberValue('bool', [1]) },
  stored: (value) => (value.kind === 'number' && typeof value.lanes[0] === 'number' ? value.lanes[0] > 0 : null),
  describe: (value) => (value.kind === 'number' && typeof value.lanes[0] === 'number' ? (value.lanes[0] > 0 ? 'True' : 'False') : 'One per cell')
})
register({ id: 'poly', label: 'Any Number or Map', domain: 'poly', fieldable: true, widget: 'scrub', tone: 'cyan', family: 'Numbers', order: 17 })
/** Takes anything as it is: for nodes that only look at or pass on a value (Preview). */
register({ id: 'any', label: 'Anything', domain: 'poly', fieldable: true, widget: null, tone: 'default', order: 19 })
/** A math operand: like `poly`, but a Tile or Biome stays one (math picks between them) instead of becoming its code. */
register({ id: 'operand', label: 'Any Number, Tile, Biome or Map', domain: 'poly', fieldable: true, widget: 'scrub', tone: 'cyan', family: 'Numbers', order: 18 })
