import { compAt, type GraphValue } from '../../../graphTypes'

/** A number input's value (one lane of it), else `fallback`. */
export const numOf = (v: GraphValue | null, fallback = 0, lane = 0): number =>
  v?.kind === 'number' && v.lanes[lane] !== undefined ? compAt(v.lanes[lane], 0, 1) : fallback

/** A Bool input's value, else `fallback`. */
export const boolOf = (v: GraphValue | null, fallback = false): boolean =>
  v?.kind === 'number' && v.lanes[0] !== undefined ? compAt(v.lanes[0], 0, 1) > 0 : fallback

/** A text or reference input as text (a reference gives its id, a Biome its code), else `fallback`. */
export const strOf = (v: GraphValue | null, fallback = ''): string => {
  if (!v) return fallback
  if (v.kind === 'string') return v.value
  if (v.kind === 'dice') return v.formula
  if (v.kind === 'ref') return v.id
  if (v.kind === 'biome') return String(Math.round(compAt(v.id, 0, 1)))
  return fallback
}

/** The id of a wired Entity, or '' when nothing (or something else) is wired. */
export const entityIdOf = (v: GraphValue | null): string => (v?.kind === 'entity' ? v.id : '')
