import {
  applySubGraphOverrides,
  cleanStoryboard,
  evaluateStoryCompare,
  interpolateStoryVars,
  isMissingNode,
  nextNodeForPort,
  nextNodesForPort,
  resolveSubGraphCallVars,
  storyboardEntryNodeId,
  type StoryNode
} from '@shared/game/storyboards'
import type { RunFrame, RunValue } from '@shared/game/storyboards/run'
import { drawFromBag, weightedIndex } from '@shared/random'
import { report } from '../../util/report'
import { loadBoard } from '../boards'
import type { RunContext } from '../context'
import { getRunNode, registerRunFrame, registerRunNode, type BranchStatus, type FrameUnwind, type StepResult } from '../registry'

const SUB_GRAPH_DEPTH = 12
const SUB_GRAPH_FRAME = 'sub_graph'

/** How many sub-graphs deep the run is right now. */
export function subGraphDepth(rt: RunContext): number {
  return rt.run.frames.filter((f) => f.kind === SUB_GRAPH_FRAME).length
}

/** Enters the first wired step of an ordered Sequence / Selector port, remembering the next step index to carry on at. */
function enterOrdered(
  node: StoryNode,
  rt: RunContext,
  kind: string,
  orderedPort: string,
  exitPort: string,
  emptyStatus: BranchStatus
): StepResult {
  const targets = nextNodesForPort(rt.board, node.id, orderedPort)
  if (targets.length > 0) {
    rt.run.frames = [...rt.run.frames, { kind, nodeId: node.id, data: { nextIndex: 1 } }]
    return { goto: targets[0].id }
  }
  return { port: exitPort, status: emptyStatus }
}

function unwindOrdered(
  frame: RunFrame,
  status: BranchStatus,
  rt: RunContext,
  orderedPort: string,
  exitPort: string,
  stopOn: BranchStatus
): FrameUnwind {
  if (status === stopOn) return { status }
  const targets = nextNodesForPort(rt.board, frame.nodeId, orderedPort)
  const nextIndex = Number(frame.data.nextIndex) || 0
  if (nextIndex < targets.length) {
    rt.run.frames = [...rt.run.frames, { ...frame, data: { nextIndex: nextIndex + 1 } }]
    return { goto: targets[nextIndex].id }
  }
  const exit = nextNodeForPort(rt.board, frame.nodeId, exitPort)
  return exit ? { goto: exit.id } : { status }
}

registerRunNode('sequence', { step: (node, rt) => enterOrdered(node, rt, 'sequence', 'then', 'done', 'pass') })
registerRunFrame('sequence', (frame, status, rt) => unwindOrdered(frame, status, rt, 'then', 'done', 'fail'))

registerRunNode('selector', { step: (node, rt) => enterOrdered(node, rt, 'selector', 'try', 'fallback', 'fail') })
registerRunFrame('selector', (frame, status, rt) => unwindOrdered(frame, status, rt, 'try', 'fallback', 'pass'))

registerRunNode('switch_var', {
  step(node, rt) {
    const vars = rt.flags()
    const key = node.data.flag?.trim() || ''
    const val = key ? vars[key] : undefined
    const hit = (node.data.cases ?? []).find((c) => evaluateStoryCompare(val, c.op, interpolateStoryVars(c.value, vars)))
    return { port: hit ? `case:${hit.id}` : 'default', status: hit ? 'pass' : 'fail' }
  }
})

registerRunNode('random_branch', {
  step(node) {
    const opts = node.data.options ?? []
    if (!opts.length) return { port: 'next' }
    return { port: `opt:${opts[weightedIndex(opts.map((o) => Math.max(1, o.weight)))].id}` }
  }
})

registerRunNode('shuffle_bag', {
  step(node, rt) {
    const draw = drawFromBag((node.data.options ?? []).map((o) => o.id), rt.run.shuffleBags[node.id] ?? [])
    if (!draw || !node.data.options?.length) return { port: 'next' }
    rt.run.shuffleBags = { ...rt.run.shuffleBags, [node.id]: draw.left }
    return { port: `opt:${draw.picked}` }
  }
})

registerRunNode('parallel', {
  step(node, rt) {
    for (const side of nextNodesForPort(rt.board, node.id, 'branches')) {
      if (isMissingNode(side.kind)) report('warning', 'storyboard', `Storyboard "${rt.run.root.title}" skipped "${side.title}": this node no longer exists, or its Module is off`)
      const effect = getRunNode(side.kind)?.effect
      if (effect) effect(side, rt)
    }
    return { port: 'next' }
  }
})

registerRunNode('sub_storyboard', {
  step(node, rt) {
    const targetId = node.data.storyboardId?.trim()
    const depth = subGraphDepth(rt)
    if (depth >= SUB_GRAPH_DEPTH) {
      report('warning', 'storyboard', `Stopped nested sub-graphs in "${rt.run.root.title}" at depth ${SUB_GRAPH_DEPTH}`)
      return { port: 'next' }
    }
    if (!targetId || targetId === rt.board.id) return { port: 'next' }
    const sub = loadBoard(rt.run.world, targetId)
    if (!sub || !sub.nodes.length) return { port: 'next' }
    const parentVars = rt.flags()
    const callVars = resolveSubGraphCallVars(sub, node.data.subInputs, parentVars)
    const restore: Record<string, RunValue | null> = {}
    for (const key of Object.keys(callVars)) restore[key] = key in rt.run.vars ? rt.run.vars[key] : null
    rt.run.vars = { ...rt.run.vars, ...callVars }
    const instantiated = applySubGraphOverrides(sub, node.data.nodeOverrides, { ...parentVars, ...callVars })
    rt.run.frames = [...rt.run.frames, { kind: SUB_GRAPH_FRAME, nodeId: node.id, data: { parent: rt.run.board, restore } }]
    rt.run.board = instantiated
    return { goto: storyboardEntryNodeId(instantiated) }
  }
})

registerRunFrame(SUB_GRAPH_FRAME, (frame, status, rt) => {
  const vars = { ...rt.run.vars }
  for (const [key, prev] of Object.entries((frame.data.restore ?? {}) as Record<string, RunValue | null>)) {
    if (prev === null) delete vars[key]
    else vars[key] = prev
  }
  rt.run.vars = vars
  const parent = cleanStoryboard(frame.data.parent, rt.run.world)
  if (!parent) return { status }
  rt.run.board = parent
  const after = nextNodeForPort(parent, frame.nodeId, 'next')
  return after ? { goto: after.id } : { status }
})
