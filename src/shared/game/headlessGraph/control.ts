import {
  applySubGraphOverrides,
  evaluateStoryCompare,
  interpolateStoryVars,
  nextNodeForPort,
  resolveSubGraphCallVars,
  type StoryNode
} from '../storyboards'
import { registerHeadlessStep } from './registry'
import type { HeadlessRuntime } from './types'

function enterBranchComposite(
  node: StoryNode,
  kind: 'sequence' | 'selector',
  portPrefix: string,
  emptyPort: string,
  emptyStatus: 'pass' | 'fail',
  rt: HeadlessRuntime
): StoryNode | null {
  const maxBranches = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
  for (let i = 1; i <= maxBranches; i += 1) {
    const next = nextNodeForPort(rt.board, node.id, `${portPrefix}_${i}`)
    if (next) {
      rt.stack.push({ kind, nodeId: node.id, nextIndex: i + 1, maxBranches })
      return next
    }
  }
  return rt.advance(node, emptyPort, emptyStatus)
}

registerHeadlessStep('sequence', (node, rt) => enterBranchComposite(node, 'sequence', 'step', 'done', 'pass', rt))
registerHeadlessStep('selector', (node, rt) => enterBranchComposite(node, 'selector', 'try', 'fallback', 'fail', rt))

registerHeadlessStep('parallel', (node, rt) => {
  const count = Math.max(1, Math.min(8, node.data.branchCount ?? 2))
  for (let i = 1; i <= count; i += 1) {
    const side = nextNodeForPort(rt.board, node.id, `branch_${i}`)
    if (side) rt.runLeaf(side)
  }
  return rt.advance(node, 'next')
})

registerHeadlessStep('sub_storyboard', (node, rt) => {
  const d = node.data
  const targetId = d.storyboardId?.trim()
  const depth = rt.ctx.depth ?? 0
  if (targetId && targetId !== rt.board.id && depth < 12 && rt.ctx.resolveSubGraph) {
    const loadedSub = rt.ctx.resolveSubGraph(targetId)
    if (loadedSub && loadedSub.nodes.length > 0) {
      const callVars = resolveSubGraphCallVars(loadedSub, d.subInputs, rt.flags)
      const subFlags: Record<string, string | number | boolean> = { ...rt.flags, ...callVars }
      const instantiated = applySubGraphOverrides(loadedSub, d.nodeOverrides, subFlags)
      const subRes = rt.runSubGraph(instantiated, { ...rt.ctx, flags: subFlags, depth: depth + 1 })
      rt.effects.push(...subRes.effects)
      rt.mutations.push(...subRes.mutations)
      rt.clockOps.push(...subRes.clockOps)
      rt.log.push(...subRes.log)
      for (const [k, v] of Object.entries(subRes.flags)) {
        if (!(k in callVars)) rt.flags[k] = v
      }
    }
  }
  return rt.advance(node, 'next')
})

registerHeadlessStep('switch_var', (node, rt) => {
  const d = node.data
  const val = d.flag?.trim() ? rt.flags[d.flag.trim()] : undefined
  const hit = (d.cases ?? []).find((c) => evaluateStoryCompare(val, c.op, interpolateStoryVars(c.value, rt.flags)))
  return rt.advance(node, hit ? `case:${hit.id}` : 'default', hit ? 'pass' : 'fail')
})

registerHeadlessStep('random_branch', (node, rt) => {
  const opts = node.data.options ?? []
  if (!opts.length) return rt.advance(node, 'next')
  const total = opts.reduce((s, o) => s + Math.max(1, o.weight), 0)
  let roll = Math.random() * total
  let picked = opts[opts.length - 1]
  for (const opt of opts) {
    roll -= Math.max(1, opt.weight)
    if (roll <= 0) {
      picked = opt
      break
    }
  }
  return rt.advance(node, `opt:${picked.id}`)
})

registerHeadlessStep('shuffle_bag', (node, rt) => {
  const opts = node.data.options ?? []
  if (!opts.length) return rt.advance(node, 'next')
  const seen = rt.shuffleUsed.get(node.id) ?? new Set<string>()
  let pool = opts.filter((o) => !seen.has(o.id))
  if (!pool.length) {
    seen.clear()
    pool = opts
  }
  const picked = pool[Math.floor(Math.random() * pool.length)]
  seen.add(picked.id)
  rt.shuffleUsed.set(node.id, seen)
  return rt.advance(node, `opt:${picked.id}`)
})

registerHeadlessStep('gate', (node, rt) => {
  const d = node.data
  const flagKey = d.flag?.trim()
  const ok = !flagKey || evaluateStoryCompare(rt.flags[flagKey], d.op ?? 'is_set', interpolateStoryVars(d.expected ?? '', rt.flags))
  return rt.advance(node, ok ? 'pass' : 'blocked', ok ? 'pass' : 'fail')
})

registerHeadlessStep('once', (node, rt) => {
  const key = node.data.onceKey?.trim() || `__once_${rt.board.id}_${node.id}`
  if (!rt.flags[key]) {
    rt.flags[key] = true
    rt.mutations.push({ kind: 'set_flag', flag: key, value: true })
    return rt.advance(node, 'first', 'pass')
  }
  return rt.advance(node, 'already', 'fail')
})

registerHeadlessStep('repeater', (node, rt) => {
  const d = node.data
  const times = Math.max(1, Math.min(50, d.repeatCount ?? 2))
  const whileFlag = d.whileFlag?.trim() || ''
  const bodyNext = nextNodeForPort(rt.board, node.id, 'body')
  if ((!whileFlag || Boolean(rt.flags[whileFlag])) && bodyNext) {
    rt.stack.push({ kind: 'repeater', nodeId: node.id, remaining: times - 1, whileFlag })
    return bodyNext
  }
  return rt.advance(node, 'done', 'pass')
})

registerHeadlessStep('chance', (node, rt) => {
  const hit = Math.random() * 100 < Math.max(0, Math.min(100, node.data.percent ?? 50))
  return rt.advance(node, hit ? 'hit' : 'miss', hit ? 'pass' : 'fail')
})

registerHeadlessStep('inverter', (node, rt) => {
  rt.stack.push({ kind: 'inverter' })
  return rt.advance(node, 'next')
})

registerHeadlessStep('force_result', (node, rt) => {
  rt.stack.push({ kind: 'force_result', status: node.data.forceStatus ?? 'pass' })
  return rt.advance(node, 'next')
})

registerHeadlessStep('cooldown', (node, rt) => {
  const d = node.data
  const key = `__cd_${d.cooldownKey?.trim() || node.id}`
  const mins = Math.max(1, d.cooldownMinutes ?? 60)
  const nowSec = rt.ctx.nowSeconds ?? Math.floor(Date.now() / 1000)
  const last = Number(rt.flags[key])
  const ready = !Number.isFinite(last) || last === 0 || nowSec - last >= mins * 60
  if (ready) {
    rt.flags[key] = nowSec
    rt.mutations.push({ kind: 'set_flag', flag: key, value: nowSec })
    return rt.advance(node, 'ready', 'pass')
  }
  return rt.advance(node, 'cooling', 'fail')
})

registerHeadlessStep('branch', (node, rt) => {
  const d = node.data
  const val = d.flag?.trim() ? rt.flags[d.flag.trim()] : undefined
  const exp = interpolateStoryVars(d.expected ?? '', rt.flags)
  const op = d.op ?? (exp.trim() ? 'eq' : 'is_set')
  const ok = evaluateStoryCompare(val, op, exp)
  return rt.advance(node, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
})

const COMPOUND_EVAL: Record<'and' | 'or' | 'nand', (results: boolean[]) => boolean> = {
  and: (r) => r.every(Boolean),
  or: (r) => r.some(Boolean),
  nand: (r) => !r.every(Boolean)
}

registerHeadlessStep('compound_check', (node, rt) => {
  const rules = node.data.rules ?? []
  const evaluated = rules.map((r) =>
    evaluateStoryCompare(rt.flags[r.flag.trim()], r.op, interpolateStoryVars(r.expected, rt.flags))
  )
  const ok = COMPOUND_EVAL[node.data.logicOp ?? 'and'](evaluated)
  return rt.advance(node, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
})

registerHeadlessStep('faction_check', (node, rt) => {
  const d = node.data
  const f = (rt.ctx.factions ?? []).find((x) => x.id === d.factionId?.trim())
  const stanceOk = !d.stance?.trim() || f?.defaultStance === d.stance.trim()
  const powerOk = d.minPower === undefined || (f?.power ?? 50) >= d.minPower
  const ok = stanceOk && powerOk
  return rt.advance(node, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
})

registerHeadlessStep('time_weather_check', (node, rt) => {
  const d = node.data
  const phaseOk = !d.dayPhase || d.dayPhase === (rt.ctx.dayPhase ?? 'day')
  const weatherOk = !d.weather?.trim() || (rt.ctx.weather ?? 'clear').toLowerCase() === d.weather.trim().toLowerCase()
  const ok = phaseOk && weatherOk
  return rt.advance(node, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
})

registerHeadlessStep('chat_handoff', (node, rt) => {
  if (node.data.openingPrompt?.trim()) rt.log.push(interpolateStoryVars(node.data.openingPrompt, rt.flags))
  return rt.unwind('pass')
})
