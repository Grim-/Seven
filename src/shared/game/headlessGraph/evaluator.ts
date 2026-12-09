import { test as testCondition } from '../core'
import type { ComponentDef } from '../core/registry'
import type { WorldMutation } from '../mutations'
import { makeConditionContext } from '../rules/conditions'
import { nextNodeForPort, STORY_NODE_BY_KIND, storyboardEntryNodeId, type Storyboard, type StoryNode } from '../storyboards'
import { getHeadlessLeaf, getHeadlessStep } from './registry'
import type {
  BranchStatus,
  Frame,
  HeadlessClockOp,
  HeadlessGraphContext,
  HeadlessGraphResult,
  HeadlessRuntime
} from './types'
import './leafs'
import './control'

const MAX_STEPS = 120

type UnwindStep = { next: StoryNode | null; status: BranchStatus }

const FRAME_UNWINDERS: {
  [K in Frame['kind']]: (frame: Extract<Frame, { kind: K }>, status: BranchStatus, rt: HeadlessRuntime) => UnwindStep
} = {
  inverter: (_frame, status) => ({ next: null, status: status === 'pass' ? 'fail' : 'pass' }),
  force_result: (frame) => ({ next: null, status: frame.status }),
  repeater: (frame, status, rt) => {
    const keepOk = !frame.whileFlag || Boolean(rt.flags[frame.whileFlag])
    if (status === 'pass' && frame.remaining > 0 && keepOk) {
      const bodyNext = nextNodeForPort(rt.board, frame.nodeId, 'body')
      if (bodyNext) {
        rt.stack.push({ ...frame, remaining: frame.remaining - 1 })
        return { next: bodyNext, status }
      }
    }
    return { next: nextNodeForPort(rt.board, frame.nodeId, 'done'), status }
  },
  sequence: (frame, status, rt) => {
    if (status === 'fail') return { next: null, status }
    for (let idx = frame.nextIndex; idx <= frame.maxBranches; idx += 1) {
      const stepNext = nextNodeForPort(rt.board, frame.nodeId, `step_${idx}`)
      if (stepNext) {
        rt.stack.push({ ...frame, nextIndex: idx + 1 })
        return { next: stepNext, status }
      }
    }
    return { next: nextNodeForPort(rt.board, frame.nodeId, 'done'), status }
  },
  selector: (frame, status, rt) => {
    if (status === 'pass') return { next: null, status }
    for (let idx = frame.nextIndex; idx <= frame.maxBranches; idx += 1) {
      const tryNext = nextNodeForPort(rt.board, frame.nodeId, `try_${idx}`)
      if (tryNext) {
        rt.stack.push({ ...frame, nextIndex: idx + 1 })
        return { next: tryNext, status }
      }
    }
    return { next: nextNodeForPort(rt.board, frame.nodeId, 'fallback'), status }
  }
}

function unwindFrame<K extends Frame['kind']>(
  frame: Extract<Frame, { kind: K }>,
  status: BranchStatus,
  rt: HeadlessRuntime
): UnwindStep {
  return FRAME_UNWINDERS[frame.kind](frame, status, rt)
}

function runSharedCondition(node: StoryNode, rt: HeadlessRuntime): StoryNode | null {
  if (!rt.ctx.self) {
    rt.log.push(`Condition "${node.title}" needs an actor and this graph has none`)
    return rt.advance(node, 'false', 'fail')
  }
  const ok = testCondition(
    node.data.condition!,
    makeConditionContext(rt.ctx.self, { flags: rt.flags, payload: rt.flags, seed: node.id })
  )
  return rt.advance(node, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
}

/**
 * Pure, synchronous Storyboard graph evaluator for background execution
 * (World Event Outcomes, Triggers, Ability/Item Pieces, and World Openings).
 * Every node kind dispatches through `registerHeadlessStep` / `registerHeadlessLeaf`.
 */
export function evaluateHeadlessGraph(
  board: Storyboard,
  ctx: HeadlessGraphContext = {}
): HeadlessGraphResult {
  const effects: ComponentDef[] = []
  const mutations: WorldMutation[] = []
  const clockOps: HeadlessClockOp[] = []
  const flags: Record<string, string | number | boolean> = { ...(ctx.flags ?? {}) }
  const log: string[] = []

  if (!board.nodes.length) return { effects, mutations, clockOps, flags, log }
  const nodeMap = new Map(board.nodes.map((n) => [n.id, n]))
  const stack: Frame[] = []
  const shuffleUsed = new Map<string, Set<string>>()

  const rt: HeadlessRuntime = {
    board,
    ctx,
    effects,
    mutations,
    clockOps,
    flags,
    log,
    emitItemEffects: ctx.emitItemEffects !== false,
    stack,
    shuffleUsed,
    unwind(initialStatus) {
      let status = initialStatus
      while (stack.length > 0) {
        const step = unwindFrame(stack.pop()!, status, rt)
        status = step.status
        if (step.next) return step.next
      }
      return null
    },
    advance(from, port, status = 'pass') {
      return nextNodeForPort(board, from.id, port) ?? rt.unwind(status)
    },
    runLeaf(node) {
      getHeadlessLeaf(node.kind)?.(node, rt)
    },
    runSubGraph(sub, subCtx) {
      return evaluateHeadlessGraph(sub, subCtx)
    }
  }

  let cur: StoryNode | null = nodeMap.get(storyboardEntryNodeId(board)) ?? null
  let steps = 0

  while (cur && steps < MAX_STEPS) {
    steps += 1
    const stepHandler = getHeadlessStep(cur.kind)
    if (stepHandler) {
      cur = stepHandler(cur, rt)
      continue
    }
    if (STORY_NODE_BY_KIND[cur.kind]?.category === 'condition' && cur.data.condition) {
      cur = runSharedCondition(cur, rt)
      continue
    }
    rt.runLeaf(cur)
    cur = rt.advance(cur, 'next')
  }

  return { effects, mutations, clockOps, flags, log }
}
