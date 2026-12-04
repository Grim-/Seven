import {
  applySubGraphOverrides,
  evaluateStoryCompare,
  interpolateStoryVars,
  nextNodeForPort,
  resolveSubGraphCallVars,
  type StoryNode
} from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { setPlayAudioTrack, useAudio } from '../../../store/audio'
import { toast } from '../../../store/toasts'
import {
  actorHasComponentOrItem,
  type BranchStatus,
  type ContinuationFrame,
  type ExecutionContext,
  type NodeHandler,
  type StepOutcome,
  type UnwindOutcome
} from './types'

// ── COMPOSITES ──

export class SequenceHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const maxBranches = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
    for (let i = 1; i <= maxBranches; i += 1) {
      const stepNode = nextNodeForPort(ctx.board, node.id, `step_${i}`)
      if (stepNode) {
        ctx.stack.push({ kind: 'sequence', nodeId: node.id, nextIndex: i + 1, maxBranches })
        return { type: 'goto', nodeId: stepNode.id }
      }
    }
    return { type: 'advance', port: 'done', status: 'pass' }
  }

  unwind(frame: Extract<ContinuationFrame, { kind: 'sequence' }>, status: BranchStatus, ctx: ExecutionContext): UnwindOutcome {
    if (status === 'fail') return { type: 'continue', status }
    for (let idx = frame.nextIndex; idx <= frame.maxBranches; idx += 1) {
      const stepNext = nextNodeForPort(ctx.board, frame.nodeId, `step_${idx}`)
      if (stepNext) {
        ctx.stack.push({ ...frame, nextIndex: idx + 1 })
        return { type: 'goto', nodeId: stepNext.id }
      }
    }
    const doneNext = nextNodeForPort(ctx.board, frame.nodeId, 'done')
    return doneNext ? { type: 'goto', nodeId: doneNext.id } : { type: 'continue', status }
  }
}

export class SelectorHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const maxBranches = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
    for (let i = 1; i <= maxBranches; i += 1) {
      const tryNode = nextNodeForPort(ctx.board, node.id, `try_${i}`)
      if (tryNode) {
        ctx.stack.push({ kind: 'selector', nodeId: node.id, nextIndex: i + 1, maxBranches })
        return { type: 'goto', nodeId: tryNode.id }
      }
    }
    return { type: 'advance', port: 'fallback', status: 'fail' }
  }

  unwind(frame: Extract<ContinuationFrame, { kind: 'selector' }>, status: BranchStatus, ctx: ExecutionContext): UnwindOutcome {
    if (status === 'pass') return { type: 'continue', status }
    for (let idx = frame.nextIndex; idx <= frame.maxBranches; idx += 1) {
      const tryNext = nextNodeForPort(ctx.board, frame.nodeId, `try_${idx}`)
      if (tryNext) {
        ctx.stack.push({ ...frame, nextIndex: idx + 1 })
        return { type: 'goto', nodeId: tryNext.id }
      }
    }
    const fallbackNext = nextNodeForPort(ctx.board, frame.nodeId, 'fallback')
    return fallbackNext ? { type: 'goto', nodeId: fallbackNext.id } : { type: 'continue', status }
  }
}

export class SwitchVarHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const flagKey = node.data.flag?.trim() || ''
    const val = flagKey ? vars[flagKey] : undefined
    const cases = node.data.cases ?? []
    const hit = cases.find((c) => evaluateStoryCompare(val, c.op, interpolateStoryVars(c.value, vars)))
    return { type: 'advance', port: hit ? `case:${hit.id}` : 'default', status: hit ? 'pass' : 'fail' }
  }
}

export class RandomBranchHandler implements NodeHandler {
  execute(node: StoryNode): StepOutcome {
    const opts = node.data.options ?? []
    if (!opts.length) return { type: 'advance', port: 'next' }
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
    return { type: 'advance', port: `opt:${picked.id}` }
  }
}

export class ShuffleBagHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const opts = node.data.options ?? []
    if (!opts.length) return { type: 'advance', port: 'next' }
    let remaining = ctx.shuffleBags[node.id]
    if (!remaining || !remaining.length) remaining = opts.map((o) => o.id)
    const pickIdx = Math.floor(Math.random() * remaining.length)
    const pickedId = remaining[pickIdx]
    ctx.shuffleBags[node.id] = remaining.filter((_, i) => i !== pickIdx)
    return { type: 'advance', port: `opt:${pickedId}` }
  }
}

export class ParallelHandler implements NodeHandler {
  async execute(node: StoryNode, ctx: ExecutionContext): Promise<StepOutcome> {
    const count = Math.max(1, Math.min(8, node.data.branchCount ?? 2))
    const sideNodes: StoryNode[] = []
    for (let i = 1; i <= count; i += 1) {
      const target = nextNodeForPort(ctx.board, node.id, `branch_${i}`)
      if (target) sideNodes.push(target)
    }
    await Promise.allSettled(sideNodes.map((sn) => ctx.runSideEffect(sn)))
    return { type: 'advance', port: 'next' }
  }
}

export class SubStoryboardHandler implements NodeHandler {
  async execute(node: StoryNode, ctx: ExecutionContext): Promise<StepOutcome> {
    const targetId = node.data.storyboardId?.trim()
    const subDepth = ctx.stack.filter((f) => f.kind === 'sub_storyboard').length
    if (!targetId || targetId === ctx.board.id || subDepth >= 12) {
      if (subDepth >= 12) toast.error('Sub-Graph Depth Limit', 'Stopped nested sub-graph recursion at depth 12.')
      return { type: 'advance', port: 'next' }
    }

    try {
      const { world } = ctx.host
      let sub = await engine('storyboards.get', { world, id: targetId })
      if ((!sub || !sub.nodes.length) && world.trim()) {
        sub = await engine('storyboards.get', { world: '', id: targetId })
      }
      if (!sub || !sub.nodes.length) return { type: 'advance', port: 'next' }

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

      const activeCallVars = { ...parentVars, ...callVars }
      const instantiated = applySubGraphOverrides(sub, node.data.nodeOverrides, activeCallVars)
      ctx.stack.push({
        kind: 'sub_storyboard',
        parentBoard: ctx.board,
        returnNodeId: node.id,
        restoreInputs
      })
      ctx.setBoard(instantiated)
      return { type: 'goto', nodeId: instantiated.entryNodeId || instantiated.nodes[0].id }
    } catch {
      return { type: 'advance', port: 'next' }
    }
  }

  unwind(frame: Extract<ContinuationFrame, { kind: 'sub_storyboard' }>, status: BranchStatus, ctx: ExecutionContext): UnwindOutcome {
    if (Object.keys(frame.restoreInputs).length > 0) {
      const restored = { ...ctx.getLocalFlags() }
      for (const [k, prevVal] of Object.entries(frame.restoreInputs)) {
        if (prevVal === undefined) delete restored[k]
        else restored[k] = prevVal
      }
      ctx.replaceLocalFlags(restored)
    }
    ctx.setBoard(frame.parentBoard)
    const afterSub = nextNodeForPort(frame.parentBoard, frame.returnNodeId, 'next')
    return afterSub ? { type: 'goto', nodeId: afterSub.id } : { type: 'continue', status }
  }
}

// ── DECORATORS ──

export class GateHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const flagKey = node.data.flag?.trim()
    const flagOk =
      !flagKey || evaluateStoryCompare(vars[flagKey], node.data.op ?? 'is_set', interpolateStoryVars(node.data.expected ?? '', vars))
    const compOk =
      !node.data.requireComponent || actorHasComponentOrItem(ctx.host.playerGame, ctx.host.catalog, node.data.requireComponent)
    const passed = flagOk && compOk
    return { type: 'advance', port: passed ? 'pass' : 'blocked', status: passed ? 'pass' : 'fail' }
  }
}

export class InverterHandler implements NodeHandler {
  execute(_node: StoryNode, ctx: ExecutionContext): StepOutcome {
    ctx.stack.push({ kind: 'inverter' })
    return { type: 'advance', port: 'next' }
  }

  unwind(_frame: Extract<ContinuationFrame, { kind: 'inverter' }>, status: BranchStatus): UnwindOutcome {
    return { type: 'continue', status: status === 'pass' ? 'fail' : 'pass' }
  }
}

export class ForceResultHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    ctx.stack.push({ kind: 'force_result', status: node.data.forceStatus ?? 'pass' })
    return { type: 'advance', port: 'next' }
  }

  unwind(frame: Extract<ContinuationFrame, { kind: 'force_result' }>): UnwindOutcome {
    return { type: 'continue', status: frame.status }
  }
}

export class OnceHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const key = node.data.onceKey?.trim() || `__once_${ctx.board.id}_${node.id}`
    if (!vars[key]) {
      ctx.setFlagValue(key, true)
      return { type: 'advance', port: 'first', status: 'pass' }
    }
    return { type: 'advance', port: 'already', status: 'fail' }
  }
}

export class RepeaterHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const times = Math.max(1, Math.min(50, node.data.repeatCount ?? 2))
    const whileFlag = node.data.whileFlag?.trim() || ''
    const flagOk = !whileFlag || Boolean(vars[whileFlag])
    const bodyNext = nextNodeForPort(ctx.board, node.id, 'body')
    if (flagOk && bodyNext) {
      ctx.stack.push({ kind: 'repeater', nodeId: node.id, remaining: times - 1, whileFlag })
      return { type: 'goto', nodeId: bodyNext.id }
    }
    return { type: 'advance', port: 'done', status: 'pass' }
  }

  unwind(frame: Extract<ContinuationFrame, { kind: 'repeater' }>, status: BranchStatus, ctx: ExecutionContext): UnwindOutcome {
    const flags = ctx.getMergedFlags()
    const keepFlagOk = !frame.whileFlag || Boolean(flags[frame.whileFlag])
    if (status === 'pass' && frame.remaining > 0 && keepFlagOk) {
      const bodyNext = nextNodeForPort(ctx.board, frame.nodeId, 'body')
      if (bodyNext) {
        ctx.stack.push({ ...frame, remaining: frame.remaining - 1 })
        return { type: 'goto', nodeId: bodyNext.id }
      }
    }
    const doneNext = nextNodeForPort(ctx.board, frame.nodeId, 'done')
    return doneNext ? { type: 'goto', nodeId: doneNext.id } : { type: 'continue', status }
  }
}

export class ChanceHandler implements NodeHandler {
  execute(node: StoryNode): StepOutcome {
    const pct = Math.max(0, Math.min(100, node.data.percent ?? 50))
    const hit = Math.random() * 100 < pct
    return { type: 'advance', port: hit ? 'hit' : 'miss', status: hit ? 'pass' : 'fail' }
  }
}

export class MoodScopeHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const prevTrack = useAudio.getState().playTrack
    const prevMood = ctx.activeMoodScope
    const prevWeather = ctx.activeWeather

    if (node.data.moodPreset) {
      ctx.setActiveMoodScope({ preset: node.data.moodPreset, strength: node.data.moodStrength ?? 0.35 })
    }
    if (node.data.weather !== undefined) {
      ctx.setActiveWeather(node.data.weather && node.data.weather !== 'clear' ? node.data.weather : null)
    }
    if (node.data.ambientTrack?.trim()) {
      setPlayAudioTrack(node.data.ambientTrack.trim())
    }

    const bodyNext = nextNodeForPort(ctx.board, node.id, 'body')
    if (bodyNext) {
      ctx.stack.push({ kind: 'mood_scope', nodeId: node.id, prevMood, prevWeather, prevTrack })
      return { type: 'goto', nodeId: bodyNext.id }
    }

    ctx.setActiveMoodScope(prevMood)
    ctx.setActiveWeather(prevWeather)
    setPlayAudioTrack(prevTrack)
    return { type: 'advance', port: 'exit', status: 'pass' }
  }

  unwind(frame: Extract<ContinuationFrame, { kind: 'mood_scope' }>, status: BranchStatus, ctx: ExecutionContext): UnwindOutcome {
    ctx.setActiveMoodScope(frame.prevMood)
    ctx.setActiveWeather(frame.prevWeather)
    setPlayAudioTrack(frame.prevTrack)
    const exitNext = nextNodeForPort(ctx.board, frame.nodeId, 'exit')
    return exitNext ? { type: 'goto', nodeId: exitNext.id } : { type: 'continue', status }
  }
}

export class CooldownHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const key = `__cd_${node.data.cooldownKey?.trim() || node.id}`
    const mins = Math.max(1, node.data.cooldownMinutes ?? 60)
    const nowSec = ctx.host.save?.clock?.time ?? Math.floor(Date.now() / 1000)
    const lastSec = Number(vars[key])
    const ready = !Number.isFinite(lastSec) || lastSec === 0 || nowSec - lastSec >= mins * 60
    if (ready) {
      ctx.setFlagValue(key, nowSec)
      return { type: 'advance', port: 'ready', status: 'pass' }
    }
    return { type: 'advance', port: 'cooling', status: 'fail' }
  }
}