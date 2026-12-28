import { parseActions, type Action } from '@shared/actions'
import { parseDecisions, type Decision } from '@shared/decisions'
import { convertActionToStoryboard, convertDecisionToStoryboard } from '@shared/game/storyboardConverters'
import type { Storyboard, StoryEdge, StoryNode, StoryScrollChoice } from '@shared/game/storyboards'
import { toId } from '@shared/ids'
import { NO_ROLL } from '@shared/storyRolls'
import { isNode, type Converted, type Node } from './pieceLists'

/** Actions and decisions once written as text on map objects, spawners, people and places, as the Storyboards they became. */

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function hasPlayText(o: Node, aKey = 'actions', dKey = 'decisions'): boolean {
  return Boolean(str(o[aKey]) || str(o[dKey]))
}

export interface PlayText {
  id: string
  worldId: string
  title: string
  actionsText: string
  decisionsText: string
  placeKey?: string
}

/** One Storyboard offering every action and decision written in the text; null when it says nothing. */
export function playTextBoard({ id, worldId, title, actionsText, decisionsText, placeKey }: PlayText): Storyboard | null {
  const shared = {
    id,
    worldId,
    presentation: 'inline' as const,
    trigger: { on: 'manual' as const, once: false, ...(placeKey ? { refId: placeKey } : {}) },
    updatedAt: Date.now()
  }
  const actions: Action[] = actionsText ? parseActions(actionsText) : []
  const decisions: Decision[] = decisionsText ? parseDecisions(decisionsText) : []
  const found: { label: string; board: Storyboard }[] = [
    ...actions.map((a, i) => {
      const label = a.attempt || `Action ${i + 1}`
      return { label, board: convertActionToStoryboard({ id: `${id}_act_${i + 1}`, name: label, action: a, tags: [] }) }
    }),
    ...decisions.map((d, i) => {
      const label = d.question || `Decision ${i + 1}`
      const board = convertDecisionToStoryboard({
        id: `${id}_dec_${i + 1}`,
        name: label,
        mode: d.decider === 'die' ? 'roll' : 'pick',
        die: Math.max(2, d.options.length || 6),
        count: Math.max(1, d.options.length),
        roller: 'player',
        prompt: d.question || '',
        options: d.options.map((o) => ({ text: o.text, roll: NO_ROLL, action: o.action ?? null })),
        tags: []
      })
      return { label, board }
    })
  ]

  if (!found.length) {
    const lines = [...actionsText.split(/\r?\n/), ...decisionsText.split(/\r?\n/)].map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean)
    if (!lines.length) return null
    const choices: StoryScrollChoice[] = lines.map((line, i) => ({ id: `c_${i + 1}`, label: line.slice(0, 80), outcomeText: line }))
    return {
      ...shared,
      title,
      description: '',
      entryNodeId: 'hub_1',
      nodes: [{ id: 'hub_1', kind: 'story_scroll', title, x: 120, y: 140, data: { text: title, allowDmImprov: true, choices } }],
      edges: []
    }
  }

  if (found.length === 1) return { ...found[0].board, ...shared, title: title || found[0].board.title }

  // Several: one opening choice leads to each.
  const choices: StoryScrollChoice[] = []
  const nodes: StoryNode[] = []
  const edges: StoryEdge[] = []
  found.forEach(({ label, board }, idx) => {
    const choice = `opt_${idx + 1}`
    const prefix = `b${idx + 1}_`
    choices.push({ id: choice, label: label.slice(0, 80) })
    for (const n of board.nodes) nodes.push({ ...n, id: `${prefix}${n.id}`, x: n.x + 380, y: n.y + idx * 320 })
    for (const e of board.edges) {
      edges.push({ ...e, id: `${prefix}${e.id}_${edges.length + 1}`, fromNodeId: `${prefix}${e.fromNodeId}`, toNodeId: `${prefix}${e.toNodeId}` })
    }
    const first = board.entryNodeId || board.nodes[0]?.id
    if (first) edges.push({ id: `hub_e_${idx + 1}`, fromNodeId: 'hub_root', fromPort: choice, toNodeId: `${prefix}${first}` })
  })
  nodes.unshift({ id: 'hub_root', kind: 'story_scroll', title, x: 60, y: 140, data: { text: title, allowDmImprov: true, choices } })
  return { ...shared, title, description: '', entryNodeId: 'hub_root', nodes, edges }
}

/** One map object without the text: what it said becomes its own Storyboard, unless it already has one. */
export function objectPlayText(o: Node): Node {
  const { actions, decisions, ...rest } = o
  if (rest.graph || !hasPlayText(o)) return rest
  const graph = playTextBoard({ id: `prop_${toId(str(o.id)) || '1'}`, worldId: '', title: str(o.name) || 'Prop', actionsText: str(actions), decisionsText: str(decisions) })
  return graph ? { ...rest, graph } : rest
}

/** Every map object with such text among layers, at any depth; `count` says how many had something to say. */
export function convertPlayText(layers: unknown): Converted {
  if (!Array.isArray(layers)) return { value: layers, count: 0 }
  let count = 0
  const value = layers.map((l) => {
    if (!isNode(l)) return l
    if (Array.isArray(l.layers)) {
      const r = convertPlayText(l.layers)
      count += r.count
      return { ...l, layers: r.value }
    }
    if (l.kind !== 'object' || !('actions' in l || 'decisions' in l)) return l
    if (hasPlayText(l)) count++
    return objectPlayText(l)
  })
  return { value, count }
}
