import type { GraphEdgeDoc } from './graph'
import type { GraphValue } from './values'
import { graphValueText } from './valueText'

export type GraphRunStatus = 'pass' | 'fail' | 'info'

/** What a run of any graph hands over to be shown: the nodes and wires it went through, what was said and what wires carried. */
export interface GraphRunRecord {
  steps: readonly { nodeId: string; title: string; status: GraphRunStatus; summary: string }[]
  visitedNodes: readonly string[]
  /** The event wires it followed, once for each time. */
  visitedEdges: readonly string[]
  /** The data wires it read. */
  wires?: readonly { edgeId: string; value: GraphValue | null; became?: GraphValue; times: number }[]
  issues?: readonly { nodeId: string; message: string }[]
}

/** One result of a run, naming the node it came from. */
export interface GraphRunLine {
  nodeId: string
  title: string
  status: GraphRunStatus
  text: string
}

export interface GraphRunView {
  /** The nodes that took part. `times`: how often it ran (0 when it only gave a value). */
  nodes: ReadonlyMap<string, { status: GraphRunStatus; times: number; said: readonly string[] }>
  /** The wires that took part. `text`: what it carried last (data wires). */
  wires: ReadonlyMap<string, { times: number; text?: string }>
  /** What went wrong, then what was done in order. */
  lines: readonly GraphRunLine[]
}

/** The most a node's own mark lists: a node in a long loop says the same thing over and over. */
const SAID = 6

function wireText(value: GraphValue | null, became: GraphValue | undefined, nameOf: (id: string) => string): string {
  if (!value) return 'Nothing'
  const text = graphValueText(value, nameOf)
  const after = became ? graphValueText(became, nameOf) : text
  return after === text ? text : `${text} → ${after}`
}

/** A run as a graph editor draws it on its board (`NodeGraphEditor.run`) and lists it (`GraphRunPanel`). */
export function graphRunView(run: GraphRunRecord, edges: readonly GraphEdgeDoc[], titleOf: (nodeId: string) => string, nameOf: (id: string) => string): GraphRunView {
  const nodes = new Map<string, { status: GraphRunStatus; times: number; said: string[] }>()
  const nodeAt = (id: string) => {
    const known = nodes.get(id)
    if (known) return known
    const made = { status: 'info' as GraphRunStatus, times: 0, said: [] as string[] }
    nodes.set(id, made)
    return made
  }
  const say = (id: string, status: GraphRunStatus, text: string): void => {
    const node = nodeAt(id)
    node.status = status
    if (node.said.length < SAID && !node.said.includes(text)) node.said.push(text)
  }

  const wires = new Map<string, { times: number; text?: string }>()
  for (const id of run.visitedEdges) wires.set(id, { times: (wires.get(id)?.times ?? 0) + 1 })
  for (const w of run.wires ?? []) wires.set(w.edgeId, { times: w.times, text: wireText(w.value, w.became, nameOf) })

  for (const id of run.visitedNodes) nodeAt(id).times++
  for (const e of edges) if (wires.has(e.id)) nodeAt(e.fromNodeId)

  const said = new Set(run.steps.map((s) => s.summary))
  const problems = (run.issues ?? []).filter((i) => !said.has(i.message))
  for (const s of run.steps) say(s.nodeId, s.status, s.summary)
  for (const i of run.issues ?? []) say(i.nodeId, 'fail', i.message)

  return {
    nodes,
    wires,
    lines: [
      ...problems.map((i): GraphRunLine => ({ nodeId: i.nodeId, title: titleOf(i.nodeId), status: 'fail', text: i.message })),
      ...run.steps.map((s): GraphRunLine => ({ nodeId: s.nodeId, title: s.title, status: s.status, text: s.summary }))
    ]
  }
}
