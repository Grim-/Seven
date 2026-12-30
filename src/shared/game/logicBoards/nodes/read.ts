import type { LogicNodeIO } from '../../../extensions/logicBoards/nodes'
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

/** The ids of a wired Group, or none. */
export const groupOf = (v: GraphValue | null): readonly string[] => (v?.kind === 'entityList' ? v.ids : [])

/** Whether an input holds anything: not left empty, not blank text, not a Group with nobody in it. A number always does, 0 too. */
export const isFilled = (v: GraphValue | null): boolean => {
  if (!v) return false
  if (v.kind === 'entity') return v.id !== ''
  if (v.kind === 'entityList') return v.ids.length > 0
  return !['string', 'dice', 'ref'].includes(v.kind) || strOf(v).trim() !== ''
}

/** Someone or something as a value to hand on, with what it has of a name, map, position and health. */
export const entityValue = (io: LogicNodeIO, id: string): Extract<GraphValue, { kind: 'entity' }> => {
  const info = id ? io.env.services.getEntityInfo(id) : null
  return {
    kind: 'entity',
    id,
    ...(info ? { name: info.name } : {}),
    ...(info?.map ? { map: info.map } : {}),
    ...(info?.position ?{ position: info.position } : {}),
    ...(info?.hp != null ? { hp: info.hp } : {}),
    ...(info?.maxHp != null ? { maxHp: info.maxHp } : {})
  }
}

/** The id of a wired Entity, or '' when nothing (or something else) is wired. */
export const entityIdOf = (v: GraphValue | null): string => (v?.kind === 'entity' ? v.id : '')
