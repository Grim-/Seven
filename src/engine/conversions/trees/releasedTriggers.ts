import '@shared/game/components'
import { WorldPiece } from '@shared/game/components/world/WorldPiece'
import { componentClass, type ConditionDef } from '@shared/game/core'
import { convertLegacyTriggerToStoryboard, LEGACY_TRIGGER_TYPES } from '@shared/game/legacyTriggerConverter'
import type { TriggerTarget } from '@shared/game/triggers'
import { ALL_SIGNALS } from '@shared/game/wireActs'
import { toId } from '@shared/ids'
import { isNode, type Node } from './pieceLists'

/**
 * Trigger zones as released versions stored them (what they did as a `type` with `values`, or as a Storyboard with flags
 * and pieces beside it) as zones that only say where and when, each thing they did a target running a Storyboard.
 */

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const nodes = (v: unknown): Node[] => (Array.isArray(v) ? v.filter(isNode) : [])

/** The fields released versions gave a trigger that zones no longer have. */
const OLD_FIELDS = ['type', 'values', 'needsItem', 'needsFlag', 'hiddenIfFlag', 'setsFlag', 'storyboardId', 'graph', 'subInputs', 'comps'] as const

export const isReleasedTrigger = (raw: Node): boolean => OLD_FIELDS.some((f) => f in raw) || !Array.isArray(raw.conditions) || !Array.isArray(raw.targets)

export interface TriggersConverted {
  triggers: Node[]
  /** The Storyboards the triggers run, to be saved where they are looked for. */
  boards: Node[]
  /** What a trigger did that nothing can do now, in words, by the trigger's name. */
  lost: string[]
}

const board = (id: string, title: string, node: Node): Node => ({
  id,
  title,
  description: '',
  presentation: 'inline',
  trigger: { on: 'manual', once: false },
  entryNodeId: node.id,
  nodes: [node],
  edges: [],
  updatedAt: 0
})

function conditionsOf(raw: Node): ConditionDef[] {
  const item = text(raw.needsItem)
  const flag = text(raw.needsFlag)
  const hidden = text(raw.hiddenIfFlag)
  return [
    ...(nodes(raw.conditions) as unknown as ConditionDef[]),
    ...(item ? [{ type: 'hasItem', id: item }] : []),
    ...(flag ? [{ type: 'storyFlag', key: flag }] : []),
    ...(hidden ? [{ type: 'not', condition: { type: 'storyFlag', key: hidden } }] : [])
  ]
}

function inputsOf(raw: unknown): { subInputs?: Record<string, string> } {
  const entries = isNode(raw) ? Object.entries(raw).map(([k, v]) => [k, String(v ?? '')]) : []
  return entries.length ? { subInputs: Object.fromEntries(entries) } : {}
}

/** One trigger of `map`. Ids are made from the map's and the trigger's, so a blueprint's trigger and a world's copy of it come out the same. */
function converted(raw: Node, map: string): { trigger: Node; boards: Node[]; lost: string[] } {
  const id = text(raw.id)
  const name = text(raw.name) || 'Trigger'
  const targets = nodes(raw.targets) as unknown as TriggerTarget[]
  const boards: Node[] = []
  const lost: string[] = []
  const run = (part: string, boardId: string, inputs: { subInputs?: Record<string, string> } = {}) =>
    targets.push({ id: `${id}_${part}`, kind: 'board', boardId, boardKind: 'storyboard', ...inputs })
  const made = (part: string, value: Node, inputs = {}) => {
    const boardId = toId(['trig', map, id, ...(part === 'board' ? [] : [part])].join('_'))
    boards.push({ ...value, id: boardId, worldId: '', updatedAt: 0 })
    run(part, boardId, inputs)
  }

  // The order they happened in: the flag was set, then the trigger's own pieces ran, then what it was for.
  const sets = text(raw.setsFlag)
  if (sets) made('flag', board('', `${name}: set ${sets}`, { id: 'set', kind: 'set_var', title: `Set ${sets}`, x: 120, y: 120, data: { varOps: [{ varName: sets, varOp: 'set', varValue: 'true' }] } }))

  const type = text(raw.type)
  const typed = LEGACY_TRIGGER_TYPES.has(type)
  const pieces = nodes(raw.comps)
  // A typed trigger's pieces only described it (they never ran); a Storyboard trigger's ran on the trigger itself, where only those acting on the world did anything.
  const acting = typed ? [] : pieces.filter((p) => componentClass(text(p.type))?.prototype instanceof WorldPiece)
  if (acting.length) made('pieces', board('', `${name}: pieces`, { id: 'run', kind: 'run_pieces', title: name, x: 120, y: 120, data: { pieces: acting, actorRef: '@player' } }))
  const idle = pieces.filter((p) => !acting.includes(p)).map((p) => text(p.type))
  if (idle.length) lost.push(`${name}: its own ${idle.join(', ')}`)

  if (typed) {
    const values = isNode(raw.values) ? raw.values : {}
    made('board', convertLegacyTriggerToStoryboard({ id, name, type, values }, '') as unknown as Node)
    if (type === 'effects' && text(values.caster)) lost.push(`${name}: the object casting its effects`)
  } else if (text(raw.storyboardId)) run('board', text(raw.storyboardId), inputsOf(raw.subInputs))
  else if (isNode(raw.graph) && nodes(raw.graph.nodes).length) made('board', { ...raw.graph, title: text(raw.graph.title) || name }, inputsOf(raw.subInputs))

  const { type: _t, values: _v, needsItem: _i, needsFlag: _f, hiddenIfFlag: _h, setsFlag: _s, storyboardId: _b, graph: _g, subInputs: _n, comps: _c, ...rest } = raw
  return { trigger: { ...rest, id, name, conditions: conditionsOf(raw), targets }, boards, lost }
}

/** Every trigger of one map, those already as they are now left alone. */
export function convertTriggers(raw: unknown, map: string): TriggersConverted {
  const out: TriggersConverted = { triggers: [], boards: [], lost: [] }
  for (const trigger of nodes(raw)) {
    const r = isReleasedTrigger(trigger) ? converted(trigger, map) : { trigger, boards: [], lost: [] }
    out.triggers.push(r.trigger)
    out.boards.push(...r.boards)
    out.lost.push(...r.lost)
  }
  return out
}

/** A world's map links from before they named a signal: each passes on everything it hears, as it did. */
export function convertLinks(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw
  return raw.map((l) => (!isNode(l) || (l.signal && l.act) ? l : { ...l, signal: l.signal || ALL_SIGNALS, act: l.act ?? { type: 'signal', signal: l.signal || '' } }))
}
