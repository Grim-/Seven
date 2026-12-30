import type { GameEntity } from './GameEntity'
import { roll } from './rng'
import type { ConditionScope } from './scope'
import type { ParamSchema, ParamSpec } from './params'

export interface ConditionDef {
  type: string
  [field: string]: unknown
}

export interface ConditionContext {
  self: GameEntity
  payload: Record<string, unknown>
  seed: string
  stat: (who: GameEntity, id: string) => number
  flags?: Record<string, unknown>
  scope?: ConditionScope
}

type Check = (def: ConditionDef, ctx: ConditionContext) => boolean
/** A condition's fields that matter outside its check, as params: chiefly the ones naming entries (a class, an item). */
type Fields = ParamSchema | (() => ParamSchema)

const checks = new Map<string, Check>()
const fieldsOf = new Map<string, Fields>()

export function registerCondition(type: string, check: Check, fields?: Fields): void {
  checks.set(type, check)
  if (fields) fieldsOf.set(type, fields)
}

export function conditionTypes(): string[] {
  return [...checks.keys()]
}

/** The fields a condition declared when it was registered (`{}` when none). */
export function conditionFields(type: string): ParamSchema {
  const fields = fieldsOf.get(type)
  return (typeof fields === 'function' ? fields() : fields) ?? {}
}

export function test(def: ConditionDef | null | undefined, ctx: ConditionContext): boolean {
  if (!def) return true
  const check = checks.get(def.type)
  return check ? check(def, ctx) : false
}

const list = (v: unknown): ConditionDef[] => (Array.isArray(v) ? (v as ConditionDef[]) : [])

const GROUP: ParamSchema = { conditions: { kind: 'conditions', default: [], description: 'The conditions in the group.' } }
const INNER: ParamSchema = { condition: { kind: 'conditions', default: null, description: 'The condition turned around.' } }
const STAT: ParamSpec = { kind: 'template', templateKind: 'stat', default: '', description: 'The stat compared.' }

registerCondition('all', (def, ctx) => list(def.conditions).every((d) => test(d, ctx)), GROUP)
registerCondition('any', (def, ctx) => list(def.conditions).some((d) => test(d, ctx)), GROUP)
registerCondition('not', (def, ctx) => !test(def.condition as ConditionDef, ctx), INNER)
registerCondition('chance', (def, ctx) => roll(ctx.seed, String(def.salt ?? 'chance')) * 100 < Number(def.percent ?? 0), {
  percent: { kind: 'number', min: 0, max: 100, default: 50, description: 'How often, out of 100.' }
})
registerCondition('stat', (def, ctx) => {
  const v = ctx.stat(ctx.self, String(def.stat))
  return v >= Number(def.min ?? -Infinity) && v <= Number(def.max ?? Infinity)
}, {
  stat: STAT,
  min: { kind: 'number', label: 'at least', default: '', description: 'The lowest it may be. Empty: no lowest.' },
  max: { kind: 'number', label: 'at most', default: '', description: 'The highest it may be. Empty: no highest.' }
})
registerCondition('is', (def, ctx) => ctx.payload[String(def.field)] === def.value, {
  field: { kind: 'text', default: '', description: 'The field of the signal.' },
  value: { kind: 'text', default: '', description: 'What it must hold.' }
})
