import { test as testCondition, type GameEntity } from './core'
import type { ComponentDef } from './core/registry'
import { makeConditionContext } from './rules/conditions'
import type { WorldMutation } from './mutations'
import {
  applySubGraphOverrides,
  evaluateStoryCompare,
  interpolateStoryVars,
  nextNodeForPort,
  resolveSubGraphCallVars,
  resolveVarOps,
  STORY_NODE_BY_KIND,
  type Storyboard,
  type StoryNode
} from './storyboards'

export interface HeadlessGraphContext {
  flags?: Record<string, string | number | boolean>
  factions?: { id: string; defaultStance?: string; power?: number }[]
  weather?: string
  dayPhase?: string
  nowSeconds?: number
  /** Optional resolver so headless graphs (`trigger` / `meta_event`) can invoke nested `sub_storyboard` graphs with `subInputs` & `nodeOverrides`. */
  resolveSubGraph?: (id: string) => Storyboard | null
  /** The acting entity, so condition nodes that read stats, items, buffs or traits can be evaluated. */
  self?: GameEntity
  /** Internal recursion depth guard. */
  depth?: number
}

export interface HeadlessGraphResult {
  effects: ComponentDef[]
  mutations: WorldMutation[]
  flags: Record<string, string | number | boolean>
  log: string[]
}

type BranchStatus = 'pass' | 'fail'

type Frame =
  | { kind: 'sequence'; nodeId: string; nextIndex: number; maxBranches: number }
  | { kind: 'selector'; nodeId: string; nextIndex: number; maxBranches: number }
  | { kind: 'repeater'; nodeId: string; remaining: number; whileFlag: string }
  | { kind: 'inverter' }
  | { kind: 'force_result'; status: BranchStatus }

const MAX_HEADLESS_STEPS = 120

/**
 * Pure, synchronous headless Behavior-Tree / Node-Graph evaluator used by:
 * - Meta-Narrative Event Outcomes (`context="meta_event"`)
 * - Trigger Actions (`context="trigger"`)
 * Evaluates Composites, Decorators, Conditions, and compiles/executes Effect & WorldMutation Leafs.
 */
export function evaluateHeadlessGraph(
  board: Storyboard,
  ctx: HeadlessGraphContext = {}
): HeadlessGraphResult {
  const effects: ComponentDef[] = []
  const mutations: WorldMutation[] = []
  const flags: Record<string, string | number | boolean> = { ...(ctx.flags ?? {}) }
  const log: string[] = []

  if (!board.nodes.length) return { effects, mutations, flags, log }
  const nodeMap = new Map(board.nodes.map((n) => [n.id, n]))
  const stack: Frame[] = []
  const shuffleUsed = new Map<string, Set<string>>()

  const emitNodeSideEffects = (node: StoryNode) => {
    const d = node.data
    if (node.kind === 'set_var') {
      for (const opRow of resolveVarOps(d)) {
        const key = opRow.varName.trim()
        if (!key) continue
        const valStr = interpolateStoryVars(opRow.varValue, flags)
        if (opRow.varOp === 'clear') {
          delete flags[key]
          mutations.push({ kind: 'clear_flag', flag: key })
        } else if (opRow.varOp === 'toggle') {
          const toggled = !Boolean(flags[key])
          flags[key] = toggled
          mutations.push({ kind: 'set_flag', flag: key, value: toggled })
        } else if (opRow.varOp === 'add' || opRow.varOp === 'sub') {
          const cur = Number(flags[key]) || 0
          const delta = Number(valStr) || 0
          const res = opRow.varOp === 'add' ? cur + delta : cur - delta
          flags[key] = res
          mutations.push({ kind: 'set_flag', flag: key, value: res })
        } else {
          const trimmed = valStr.trim()
          let parsed: string | number | boolean = trimmed
          if (trimmed === 'true') parsed = true
          else if (trimmed === 'false') parsed = false
          else if (trimmed !== '' && Number.isFinite(Number(trimmed))) parsed = Number(trimmed)
          flags[key] = parsed
          mutations.push({ kind: 'set_flag', flag: key, value: parsed })
        }
      }
      return
    }

    if (node.kind === 'world_mutation' && d.mutations?.length) {
      mutations.push(...d.mutations)
      return
    }

    if (node.kind === 'faction_shift' && d.factionId?.trim()) {
      const st = d.stance
      const stance =
        st === 'allied' || st === 'friendly' || st === 'neutral' || st === 'unfriendly' || st === 'hostile'
          ? st
          : undefined
      mutations.push({
        kind: 'shift_faction',
        factionId: d.factionId.trim(),
        ...(d.powerDelta !== undefined ? { powerDelta: d.powerDelta } : {}),
        ...(stance ? { stance } : {})
      })
      if (d.boardMessage?.trim()) log.push(interpolateStoryVars(d.boardMessage, flags))
      return
    }

    if (node.kind === 'grant_reward') {
      if (d.itemId?.trim() || (d.gold ?? 0) !== 0) {
        mutations.push({
          kind: 'grant_item',
          itemId: d.itemId?.trim() || '',
          ...(d.quantity ? { quantity: d.quantity } : {}),
          ...(d.gold ? { gold: d.gold } : {})
        })
        effects.push({
          type: 'action.giveItem',
          item: d.itemId?.trim() || '',
          count: String(d.quantity ?? 1),
          gold: String(d.gold ?? 0)
        })
      }
      if ((d.xp ?? 0) > 0) {
        mutations.push({
          kind: 'award_xp',
          amount: d.xp!,
          ...(d.reason ? { reason: interpolateStoryVars(d.reason, flags) } : {})
        })
      }
      return
    }

    if (node.kind === 'move_actor' && d.actorRef?.trim() && d.placeKey?.trim()) {
      mutations.push({
        kind: 'move_npc',
        npcId: d.actorRef.trim(),
        placeKey: d.placeKey.trim(),
        ...(d.mapId ? { mapId: d.mapId } : {})
      })
      return
    }

    if (node.kind === 'unlock_knowledge' && d.knowledgeKey?.trim()) {
      const k = `knowledge_${d.knowledgeKey.trim()}`
      flags[k] = true
      mutations.push({ kind: 'set_flag', flag: k, value: true })
      if (d.text?.trim()) log.push(interpolateStoryVars(d.text, flags))
      return
    }

    if (node.kind === 'chronicle_note' && d.text?.trim()) {
      log.push(interpolateStoryVars(d.text, flags))
      return
    }

    if (node.kind === 'trigger_damage') {
      effects.push({
        type: 'action.damage',
        amount: d.damageAmount || '10',
        damageType: d.damageType || 'piercing'
      })
      return
    }

    if (node.kind === 'trigger_heal') {
      effects.push({
        type: 'action.heal',
        amount: d.healAmount || '25'
      })
      return
    }

    if (node.kind === 'trigger_buff' && d.buffId?.trim()) {
      effects.push({
        type: 'action.applyBuff',
        buff: d.buffId.trim()
      })
      return
    }

    if (node.kind === 'trigger_loot' && d.lootTableId?.trim()) {
      effects.push({
        type: 'world.rollLoot',
        table: d.lootTableId.trim()
      })
      return
    }

    if (node.kind === 'trigger_combat') {
      effects.push({
        type: 'world.startCombat',
        creature: d.monsterId?.trim() || ''
      })
    }
  }

  const unwind = (initialStatus: BranchStatus): StoryNode | null => {
    let status = initialStatus
    while (stack.length > 0) {
      const frame = stack.pop()!
      if (frame.kind === 'inverter') {
        status = status === 'pass' ? 'fail' : 'pass'
        continue
      }
      if (frame.kind === 'force_result') {
        status = frame.status
        continue
      }
      if (frame.kind === 'repeater') {
        const keepOk = !frame.whileFlag || Boolean(flags[frame.whileFlag])
        if (status === 'pass' && frame.remaining > 0 && keepOk) {
          const bodyNext = nextNodeForPort(board, frame.nodeId, 'body')
          if (bodyNext) {
            stack.push({ ...frame, remaining: frame.remaining - 1 })
            return bodyNext
          }
        }
        const doneNext = nextNodeForPort(board, frame.nodeId, 'done')
        if (doneNext) return doneNext
        continue
      }
      if (frame.kind === 'sequence') {
        if (status === 'fail') continue
        for (let idx = frame.nextIndex; idx <= frame.maxBranches; idx += 1) {
          const stepNext = nextNodeForPort(board, frame.nodeId, `step_${idx}`)
          if (stepNext) {
            stack.push({ ...frame, nextIndex: idx + 1 })
            return stepNext
          }
        }
        const doneNext = nextNodeForPort(board, frame.nodeId, 'done')
        if (doneNext) return doneNext
        continue
      }
      if (frame.kind === 'selector') {
        if (status === 'pass') continue
        for (let idx = frame.nextIndex; idx <= frame.maxBranches; idx += 1) {
          const tryNext = nextNodeForPort(board, frame.nodeId, `try_${idx}`)
          if (tryNext) {
            stack.push({ ...frame, nextIndex: idx + 1 })
            return tryNext
          }
        }
        const fb = nextNodeForPort(board, frame.nodeId, 'fallback')
        if (fb) return fb
      }
    }
    return null
  }

  const advance = (from: StoryNode, port: string, status: BranchStatus = 'pass'): StoryNode | null => {
    return nextNodeForPort(board, from.id, port) ?? unwind(status)
  }

  let cur: StoryNode | null = nodeMap.get(board.entryNodeId) ?? board.nodes[0] ?? null
  let steps = 0

  while (cur && steps < MAX_HEADLESS_STEPS) {
    steps += 1
    const d = cur.data

    if (cur.kind === 'sequence') {
      const maxBranches = Math.max(1, Math.min(12, d.branchCount ?? 2))
      let entered: StoryNode | null = null
      for (let i = 1; i <= maxBranches; i += 1) {
        const s = nextNodeForPort(board, cur.id, `step_${i}`)
        if (s) {
          stack.push({ kind: 'sequence', nodeId: cur.id, nextIndex: i + 1, maxBranches })
          entered = s
          break
        }
      }
      cur = entered ?? advance(cur, 'done', 'pass')
      continue
    }

    if (cur.kind === 'selector') {
      const maxBranches = Math.max(1, Math.min(12, d.branchCount ?? 2))
      let entered: StoryNode | null = null
      for (let i = 1; i <= maxBranches; i += 1) {
        const tNode = nextNodeForPort(board, cur.id, `try_${i}`)
        if (tNode) {
          stack.push({ kind: 'selector', nodeId: cur.id, nextIndex: i + 1, maxBranches })
          entered = tNode
          break
        }
      }
      cur = entered ?? advance(cur, 'fallback', 'fail')
      continue
    }

    if (cur.kind === 'parallel') {
      const count = Math.max(1, Math.min(8, d.branchCount ?? 2))
      for (let i = 1; i <= count; i += 1) {
        const side = nextNodeForPort(board, cur.id, `branch_${i}`)
        if (side) emitNodeSideEffects(side)
      }
      cur = advance(cur, 'next')
      continue
    }

    if (cur.kind === 'sub_storyboard') {
      const targetId = d.storyboardId?.trim()
      const depth = ctx.depth ?? 0
      if (targetId && targetId !== board.id && depth < 12 && ctx.resolveSubGraph) {
        const loadedSub = ctx.resolveSubGraph(targetId)
        if (loadedSub && loadedSub.nodes.length > 0) {
          const callVars = resolveSubGraphCallVars(loadedSub, d.subInputs, flags)
          const subFlags: Record<string, string | number | boolean> = { ...flags, ...callVars }
          const instantiated = applySubGraphOverrides(loadedSub, d.nodeOverrides, subFlags)
          const subRes = evaluateHeadlessGraph(instantiated, { ...ctx, flags: subFlags, depth: depth + 1 })
          effects.push(...subRes.effects)
          mutations.push(...subRes.mutations)
          log.push(...subRes.log)
          // Bubble up any newly written output variables without clobbering parent vars passed as scoped inputs
          for (const [k, v] of Object.entries(subRes.flags)) {
            if (!(k in callVars)) flags[k] = v
          }
        }
      }
      cur = advance(cur, 'next')
      continue
    }

    if (cur.kind === 'switch_var') {
      const val = d.flag?.trim() ? flags[d.flag.trim()] : undefined
      const hit = (d.cases ?? []).find((c) => evaluateStoryCompare(val, c.op, interpolateStoryVars(c.value, flags)))
      cur = advance(cur, hit ? `case:${hit.id}` : 'default', hit ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'random_branch') {
      const opts = d.options ?? []
      if (!opts.length) {
        cur = advance(cur, 'next')
        continue
      }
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
      cur = advance(cur, `opt:${picked.id}`)
      continue
    }

    if (cur.kind === 'shuffle_bag') {
      const opts = d.options ?? []
      if (!opts.length) {
        cur = advance(cur, 'next')
        continue
      }
      const seen = shuffleUsed.get(cur.id) ?? new Set<string>()
      let pool = opts.filter((o) => !seen.has(o.id))
      if (!pool.length) {
        seen.clear()
        pool = opts
      }
      const picked = pool[Math.floor(Math.random() * pool.length)]
      seen.add(picked.id)
      shuffleUsed.set(cur.id, seen)
      cur = advance(cur, `opt:${picked.id}`)
      continue
    }

    if (cur.kind === 'gate') {
      const flagKey = d.flag?.trim()
      const ok = !flagKey || evaluateStoryCompare(flags[flagKey], d.op ?? 'is_set', interpolateStoryVars(d.expected ?? '', flags))
      cur = advance(cur, ok ? 'pass' : 'blocked', ok ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'once') {
      const key = d.onceKey?.trim() || `__once_${board.id}_${cur.id}`
      if (!flags[key]) {
        flags[key] = true
        mutations.push({ kind: 'set_flag', flag: key, value: true })
        cur = advance(cur, 'first', 'pass')
      } else {
        cur = advance(cur, 'already', 'fail')
      }
      continue
    }

    if (cur.kind === 'repeater') {
      const times = Math.max(1, Math.min(50, d.repeatCount ?? 2))
      const whileFlag = d.whileFlag?.trim() || ''
      const bodyNext = nextNodeForPort(board, cur.id, 'body')
      if ((!whileFlag || Boolean(flags[whileFlag])) && bodyNext) {
        stack.push({ kind: 'repeater', nodeId: cur.id, remaining: times - 1, whileFlag })
        cur = bodyNext
      } else {
        cur = advance(cur, 'done', 'pass')
      }
      continue
    }

    if (cur.kind === 'chance') {
      const hit = Math.random() * 100 < Math.max(0, Math.min(100, d.percent ?? 50))
      cur = advance(cur, hit ? 'hit' : 'miss', hit ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'inverter') {
      stack.push({ kind: 'inverter' })
      cur = advance(cur, 'next')
      continue
    }

    if (cur.kind === 'force_result') {
      stack.push({ kind: 'force_result', status: d.forceStatus ?? 'pass' })
      cur = advance(cur, 'next')
      continue
    }

    if (cur.kind === 'cooldown') {
      const key = `__cd_${d.cooldownKey?.trim() || cur.id}`
      const mins = Math.max(1, d.cooldownMinutes ?? 60)
      const nowSec = ctx.nowSeconds ?? Math.floor(Date.now() / 1000)
      const last = Number(flags[key])
      const ready = !Number.isFinite(last) || last === 0 || nowSec - last >= mins * 60
      if (ready) {
        flags[key] = nowSec
        mutations.push({ kind: 'set_flag', flag: key, value: nowSec })
        cur = advance(cur, 'ready', 'pass')
      } else {
        cur = advance(cur, 'cooling', 'fail')
      }
      continue
    }

    if (STORY_NODE_BY_KIND[cur.kind]?.category === 'condition' && d.condition) {
      if (!ctx.self) {
        log.push(`Condition "${cur.title}" needs an actor and this graph has none`)
        cur = advance(cur, 'false', 'fail')
        continue
      }
      const ok = testCondition(
        d.condition,
        makeConditionContext(ctx.self, { flags, payload: flags, seed: cur.id })
      )
      cur = advance(cur, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'branch') {
      const val = d.flag?.trim() ? flags[d.flag.trim()] : undefined
      const exp = interpolateStoryVars(d.expected ?? '', flags)
      const op = d.op ?? (exp.trim() ? 'eq' : 'is_set')
      const ok = evaluateStoryCompare(val, op, exp)
      cur = advance(cur, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'compound_check') {
      const rules = d.rules ?? []
      const evalR = (r: { flag: string; op: NonNullable<StoryNode['data']['op']>; expected: string }) =>
        evaluateStoryCompare(flags[r.flag.trim()], r.op, interpolateStoryVars(r.expected, flags))
      const logic = d.logicOp ?? 'and'
      const ok = logic === 'and' ? rules.every(evalR) : logic === 'or' ? rules.some(evalR) : !rules.every(evalR)
      cur = advance(cur, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'faction_check') {
      const f = (ctx.factions ?? []).find((x) => x.id === d.factionId?.trim())
      const stanceOk = !d.stance?.trim() || f?.defaultStance === d.stance.trim()
      const powerOk = d.minPower === undefined || (f?.power ?? 50) >= d.minPower
      const ok = stanceOk && powerOk
      cur = advance(cur, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'time_weather_check') {
      const phaseOk = !d.dayPhase || d.dayPhase === (ctx.dayPhase ?? 'day')
      const weatherOk = !d.weather?.trim() || (ctx.weather ?? 'clear').toLowerCase() === d.weather.trim().toLowerCase()
      const ok = phaseOk && weatherOk
      cur = advance(cur, ok ? 'true' : 'false', ok ? 'pass' : 'fail')
      continue
    }

    if (cur.kind === 'chat_handoff') {
      if (d.openingPrompt?.trim()) log.push(interpolateStoryVars(d.openingPrompt, flags))
      cur = unwind('pass')
      continue
    }

    emitNodeSideEffects(cur)
    cur = advance(cur, 'next')
  }

  return { effects, mutations, flags, log }
}
