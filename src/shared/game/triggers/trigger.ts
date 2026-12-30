import type { ShapeForm } from '@shared/shapes'
import { cleanPropertyOverrides, type PropertyOverrides } from '@shared/graphTypes'
import { cleanStoryboard, isLogicBoard, type Storyboard } from '../storyboards'
import { cleanInteractionPoints } from '../core/params'
import { test, type ComponentDef, type ConditionContext, type ConditionDef, type Verb } from '../core'

export type TriggerFires = 'enter' | 'exit' | 'interact'

export const TRIGGER_INTERACT_VERB: Verb = { id: 'trigger.activate', label: 'Activate {name}', rank: 0 }

export type TriggerTarget =
  | { id: string; kind: 'object'; targetKey: string; verb?: string }
  | {
      id: string
      kind: 'board'
      boardId: string
      boardKind?: 'storyboard' | 'logic'
      /** Typed overrides for the board's exposed `GraphProperty` fields (keyed by property id). */
      propertyOverrides?: PropertyOverrides
      /** Private one-off board owned directly by this trigger (never clutters the Studio library). */
      inlineBoard?: Storyboard
    }
  | { id: string; kind: 'signal'; signal: string }

/**
 * Pure spatial glue on a map: defines WHERE (`shape`), WHEN (`fires`, `once`, composable `conditions`),
 * and WHAT fires (`targets`: linked map objects/props/NPCs and/or Storyboards & Logic Boards).
 */
export interface TriggerDef {
  id: string
  name: string
  shape: ShapeForm
  fires: TriggerFires
  once: boolean
  conditions: ConditionDef[]
  targets: TriggerTarget[]
  interactionPoints?: ComponentDef[]
  /** The map object carrying it (a Trigger Zone piece); left out for a trigger drawn on the map. */
  object?: string
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function cleanConditions(raw: unknown): ConditionDef[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (c): c is ConditionDef => Boolean(c && typeof c === 'object' && !Array.isArray(c) && typeof (c as ConditionDef).type === 'string')
  )
}

function cleanTargets(raw: unknown, _worldId = ''): TriggerTarget[] {
  if (!Array.isArray(raw)) return []
  const out: TriggerTarget[] = []
  for (const entry of raw) {
    const t = obj(entry)
    const id = str(t.id).trim() || crypto.randomUUID()
    if (t.kind === 'object') {
      const targetKey = str(t.targetKey).trim()
      if (!targetKey) continue
      const verb = str(t.verb).trim()
      out.push({ id, kind: 'object', targetKey, ...(verb ? { verb } : {}) })
    } else if (t.kind === 'board') {
      const boardId = str(t.boardId).trim()
      const inlineBoard =
        t.inlineBoard && typeof t.inlineBoard === 'object'
          ? cleanStoryboard(t.inlineBoard, _worldId, str((t.inlineBoard as Record<string, unknown>).id) || `inline_${id}`) ?? undefined
          : undefined
      if (!boardId && !inlineBoard) continue
      const boardKind: 'storyboard' | 'logic' = inlineBoard
        ? isLogicBoard(inlineBoard)
          ? 'logic'
          : 'storyboard'
        : t.boardKind === 'logic'
          ? 'logic'
          : 'storyboard'
      const propertyOverrides = cleanPropertyOverrides(t.propertyOverrides)
      out.push({
        id,
        kind: 'board',
        boardId: inlineBoard ? inlineBoard.id : boardId,
        boardKind,
        ...(propertyOverrides ? { propertyOverrides } : {}),
        ...(inlineBoard ? { inlineBoard } : {})
      })
    } else if (t.kind === 'signal') {
      const signal = str(t.signal).trim()
      if (!signal) continue
      out.push({ id, kind: 'signal', signal })
    }
  }
  return out
}

export function cleanTrigger(raw: unknown, shape: ShapeForm | null, _worldId = ''): TriggerDef | null {
  const v = obj(raw)
  const id = str(v.id).trim()
  if (!shape || !id) return null

  const fires: TriggerFires =
    v.fires === 'enter' || v.fires === 'exit' || v.fires === 'interact' ? v.fires : 'interact'

  return {
    id,
    name: str(v.name).trim() || 'Trigger',
    shape,
    fires,
    once: v.once === true,
    conditions: cleanConditions(v.conditions),
    targets: cleanTargets(v.targets, _worldId),
    interactionPoints: cleanInteractionPoints(v.interactionPoints)
  }
}

export interface NewTriggerOptions {
  name?: string
  fires?: TriggerFires
  once?: boolean
  conditions?: ConditionDef[]
  targets?: TriggerTarget[]
}

export function newTrigger(shape: ShapeForm, opts: NewTriggerOptions = {}): TriggerDef {
  return {
    id: crypto.randomUUID(),
    name: opts.name?.trim() || 'Trigger',
    shape,
    fires: opts.fires ?? 'interact',
    once: opts.once ?? false,
    conditions: opts.conditions ? [...opts.conditions] : [],
    targets: opts.targets ? [...opts.targets] : []
  }
}

export function triggerBadgeLabel(trigger: TriggerDef): string {
  const n = trigger.targets.length
  if (n === 0) return 'Unlinked'
  if (n === 1) {
    const first = trigger.targets[0]
    return first.kind === 'object'
      ? 'Object'
      : first.kind === 'signal'
        ? `Signal: ${first.signal}`
        : first.boardKind === 'logic'
          ? 'Logic'
          : 'Storyboard'
  }
  return `${n} targets`
}

/** Collects all story flag keys referenced anywhere inside a condition tree. */
export function conditionFlagsIn(conditions: ConditionDef[]): string[] {
  const out = new Set<string>()
  const walk = (list: ConditionDef[]) => {
    for (const c of list) {
      if (c.type === 'storyFlag' && typeof c.key === 'string' && c.key.trim()) out.add(c.key.trim())
      if (c.condition && typeof c.condition === 'object') walk([c.condition as ConditionDef])
      if (Array.isArray(c.conditions)) walk(c.conditions as ConditionDef[])
    }
  }
  walk(conditions)
  return [...out]
}

export function triggerFlagsIn(trigger: TriggerDef): string[] {
  return conditionFlagsIn(trigger.conditions)
}

/** Resolves all conditions that must pass for a TriggerZone to fire. */
export function triggerConditionsOf(trigger: TriggerDef): ConditionDef[] {
  return trigger.conditions
}

/** Returns the first failing condition, or `undefined` if all pass. */
export function firstBlockingCondition(conditions: ConditionDef[], context: ConditionContext): ConditionDef | undefined {
  return conditions.find((rule) => !test(rule, context))
}

/** Standard `world.emitEvent` piece emitted down outgoing map links when a TriggerZone fires. */
export function triggerSignalDef(trigger: TriggerDef): ComponentDef {
  const event = trigger.fires === 'enter' ? 'OnEnter' : trigger.fires === 'exit' ? 'OnExit' : 'OnInteract'
  return { type: 'world.emitEvent', event }
}

/** Concise 1-line plain-English summary of what a TriggerZone does. */
export function describeTriggerSummary(
  trigger: TriggerDef,
  resolve?: { objectName?: (targetKey: string) => string; boardTitle?: (boardId: string) => string }
): string {
  const when = trigger.fires === 'enter' ? 'On step in' : trigger.fires === 'exit' ? 'On step out' : 'On interact'
  const condPart = trigger.conditions.length
    ? ` (${trigger.conditions.length} condition${trigger.conditions.length === 1 ? '' : 's'})`
    : ''
  if (!trigger.targets.length) return `${when}${condPart} → no targets linked`
  const targetNames = trigger.targets.map((t) =>
    t.kind === 'object'
      ? (resolve?.objectName?.(t.targetKey) ?? t.targetKey)
      : t.kind === 'signal'
        ? `Emit "${t.signal}"`
        : (resolve?.boardTitle?.(t.boardId) ?? t.boardId)
  )
  return `${when}${condPart} → ${targetNames.join(', then ')}`
}
