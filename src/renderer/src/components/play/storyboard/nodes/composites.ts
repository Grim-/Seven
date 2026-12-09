import {
  applySubGraphOverrides,
  evaluateStoryCompare,
  interpolateStoryVars,
  nextNodeForPort,
  resolveSubGraphCallVars,
  storyboardEntryNodeId,
  type StoryNode
} from '@shared/game/storyboards'
import { engine } from '../../../../lib/ipc'
import { noteFailure } from '../../../../store/problems'
import { toast } from '../../../../store/toasts'
import { registerStoryNode } from '../registry'
import type { BranchStatus, ExecutionContext, UnwindStep } from '../types'

function pushIndexedComposite(
  nodeId: string,
  portPrefix: string,
  exitPort: string,
  stopOnStatus: BranchStatus,
  nextIndex: number,
  maxBranches: number,
  ctx: ExecutionContext
): void {
  ctx.stack.push({
    unwind(status: BranchStatus, uCtx: ExecutionContext, uStep: UnwindStep) {
      if (status === stopOnStatus) return uStep.passStatus(status)
      for (let idx = nextIndex; idx <= maxBranches; idx += 1) {
        const next = nextNodeForPort(uCtx.board, nodeId, `${portPrefix}_${idx}`)
        if (next) {
          pushIndexedComposite(nodeId, portPrefix, exitPort, stopOnStatus, idx + 1, maxBranches, uCtx)
          return uStep.goto(next.id)
        }
      }
      const exitNext = nextNodeForPort(uCtx.board, nodeId, exitPort)
      return exitNext ? uStep.goto(exitNext.id) : uStep.passStatus(status)
    }
  })
}

registerStoryNode({
  kind: 'sequence',
  execute(node, ctx, step) {
    const maxBranches = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
    for (let i = 1; i <= maxBranches; i += 1) {
      const stepNode = nextNodeForPort(ctx.board, node.id, `step_${i}`)
      if (stepNode) {
        pushIndexedComposite(node.id, 'step', 'done', 'fail', i + 1, maxBranches, ctx)
        step.goto(stepNode.id)
        return
      }
    }
    step.advance('done', 'pass')
  }
})

registerStoryNode({
  kind: 'selector',
  execute(node, ctx, step) {
    const maxBranches = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
    for (let i = 1; i <= maxBranches; i += 1) {
      const tryNode = nextNodeForPort(ctx.board, node.id, `try_${i}`)
      if (tryNode) {
        pushIndexedComposite(node.id, 'try', 'fallback', 'pass', i + 1, maxBranches, ctx)
        step.goto(tryNode.id)
        return
      }
    }
    step.advance('fallback', 'fail')
  }
})

registerStoryNode({
  kind: 'switch_var',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const flagKey = node.data.flag?.trim() || ''
    const val = flagKey ? vars[flagKey] : undefined
    const cases = node.data.cases ?? []
    const hit = cases.find((c) => evaluateStoryCompare(val, c.op, interpolateStoryVars(c.value, vars)))
    step.advance(hit ? `case:${hit.id}` : 'default', hit ? 'pass' : 'fail')
  }
})

registerStoryNode({
  kind: 'random_branch',
  execute(node, _ctx, step) {
    const opts = node.data.options ?? []
    if (!opts.length) {
      step.advance('next')
      return
    }
    const totalWeight = opts.reduce((acc, o) => acc + Math.max(1, o.weight), 0)
    let roll = Math.random() * totalWeight
    let picked = opts[opts.length - 1]
    for (const opt of opts) {
      roll -= Math.max(1, opt.weight)
      if (roll <= 0) {
        picked = opt
        break
      }
    }
    step.advance(`opt:${picked.id}`)
  }
})

registerStoryNode({
  kind: 'shuffle_bag',
  execute(node, ctx, step) {
    const opts = node.data.options ?? []
    if (!opts.length) {
      step.advance('next')
      return
    }
    let remaining = ctx.shuffleBags[node.id]
    if (!remaining || !remaining.length) remaining = opts.map((o) => o.id)
    const pickIdx = Math.floor(Math.random() * remaining.length)
    const pickedId = remaining[pickIdx]
    ctx.shuffleBags[node.id] = remaining.filter((_, i) => i !== pickIdx)
    step.advance(`opt:${pickedId}`)
  }
})

registerStoryNode({
  kind: 'parallel',
  async execute(node, ctx, step) {
    const count = Math.max(1, Math.min(8, node.data.branchCount ?? 2))
    const sideNodes: StoryNode[] = []
    for (let i = 1; i <= count; i += 1) {
      const target = nextNodeForPort(ctx.board, node.id, `branch_${i}`)
      if (target) sideNodes.push(target)
    }
    await Promise.all(sideNodes.map((sn) => ctx.runSideEffect(sn)))
    step.advance('next')
  }
})

registerStoryNode({
  kind: 'sub_storyboard',
  async execute(node, ctx, step) {
    const targetId = node.data.storyboardId?.trim()
    const subDepth = ctx.stack.filter((f) => f.isSubGraph).length
    if (!targetId || targetId === ctx.board.id || subDepth >= 12) {
      if (subDepth >= 12) toast.error('Sub-Graph Depth Limit', 'Stopped nested sub-graph recursion at depth 12.')
      step.advance('next')
      return
    }

    try {
      const { world } = ctx.host
      let sub = await engine('storyboards.get', { world, id: targetId })
      if ((!sub || !sub.nodes.length) && world.trim()) {
        sub = await engine('storyboards.get', { world: '', id: targetId })
      }
      if (!sub || !sub.nodes.length) {
        step.advance('next')
        return
      }

      const parentBoard = ctx.board
      const parentVars = ctx.getMergedFlags()
      const callVars = resolveSubGraphCallVars(sub, node.data.subInputs, parentVars)
      const restoreInputs: Record<string, string | number | boolean | undefined> = {}
      if (Object.keys(callVars).length > 0) {
        const currentLocal = ctx.getLocalFlags()
        const nextLocal = { ...currentLocal }
        for (const [k, v] of Object.entries(callVars)) {
          restoreInputs[k] = Object.prototype.hasOwnProperty.call(currentLocal, k) ? currentLocal[k] : undefined
          nextLocal[k] = v
        }
        ctx.replaceLocalFlags(nextLocal)
      }

      const instantiated = applySubGraphOverrides(sub, node.data.nodeOverrides, { ...parentVars, ...callVars })
      ctx.stack.push({
        isSubGraph: true,
        unwind(status, uCtx, uStep) {
          if (Object.keys(restoreInputs).length > 0) {
            const restored = { ...uCtx.getLocalFlags() }
            for (const [k, prevVal] of Object.entries(restoreInputs)) {
              if (prevVal === undefined) delete restored[k]
              else restored[k] = prevVal
            }
            uCtx.replaceLocalFlags(restored)
          }
          uCtx.setBoard(parentBoard)
          const afterSub = nextNodeForPort(parentBoard, node.id, 'next')
          return afterSub ? uStep.goto(afterSub.id) : uStep.passStatus(status)
        }
      })

      ctx.setBoard(instantiated)
      step.goto(storyboardEntryNodeId(instantiated))
    } catch (err) {
      noteFailure('storyboard', `Could not load sub-storyboard "${targetId}"`)(err)
      step.advance('next')
    }
  }
})
