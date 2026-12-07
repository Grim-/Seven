import { actionEffects, FAIL_EVENT, PASS_EVENT, targetOf, type ActionCheck } from '../actions'
import { hasSwap, type CardSwap } from '../cardDecks'
import { toId } from '../ids'
import type { PickOption } from '../pickDecision'
import type { StoredAction } from '../storedAction'
import type { StoredDecision } from '../storedDecision'
import { NO_ROLL, optionRollLabel } from '../storyRolls'
import { USE_TRIGGER_ACTION } from './components/action/storedPiece'
import type { ComponentDef } from './core/registry'
import type { Storyboard, StoryEdge, StoryNode, StoryScrollChoice } from './storyboards'
import { triggerActionEffects, type StoredTriggerAction } from './triggerActions'

const COL = [80, 420, 760, 1100]

export interface EffectNodeSpec {
  kind: StoryNode['kind']
  title: (params: Record<string, unknown>) => string
  data: (params: Record<string, unknown>) => StoryNode['data']
}

const EFFECT_NODES = new Map<string, EffectNodeSpec>()

export function registerEffectNode(type: string, spec: EffectNodeSpec): void {
  EFFECT_NODES.set(type, spec)
}

const num = (v: unknown, fallback: number): number => (Number.isFinite(Number(v)) ? Number(v) : fallback)

registerEffectNode('action.damage', {
  kind: 'trigger_damage',
  title: (p) => `Deal ${String(p.amount ?? '10')} ${String(p.damageType ?? 'damage')}`,
  data: (p) => ({ damageAmount: String(p.amount ?? '10'), damageType: String(p.damageType ?? 'piercing') })
})

registerEffectNode('action.heal', {
  kind: 'trigger_heal',
  title: (p) => `Heal ${String(p.amount ?? '25')}`,
  data: (p) => ({ healAmount: String(p.amount ?? '25') })
})

registerEffectNode('action.applyBuff', {
  kind: 'trigger_buff',
  title: (p) => `Apply ${String(p.buff ?? 'Buff')}`,
  data: (p) => ({ buffId: String(p.buff ?? '') })
})

registerEffectNode('action.giveItem', {
  kind: 'grant_reward',
  title: () => 'Grant Reward',
  data: (p) => ({ itemId: String(p.item ?? ''), quantity: num(p.count, 1), gold: num(p.gold, 0) })
})

registerEffectNode('world.rollLoot', {
  kind: 'trigger_loot',
  title: (p) => `Roll Loot: ${String(p.table ?? '')}`,
  data: (p) => ({ lootTableId: String(p.table ?? '') })
})

registerEffectNode('world.setFlag', {
  kind: 'set_var',
  title: (p) => `Set ${String(p.flag ?? 'flag')}`,
  data: (p) => {
    const flag = String(p.flag ?? 'flag')
    const value = String(p.value ?? 'true')
    return { varOps: [{ varName: flag, varOp: 'set', varValue: value }] }
  }
})

registerEffectNode('world.startCombat', {
  kind: 'trigger_combat',
  title: () => 'Start Combat',
  data: (p) => ({ monsterId: String(p.creature ?? '') })
})

registerEffectNode('world.changeMap', {
  kind: 'travel_map',
  title: (p) => `Travel to ${String(p.place || p.map || 'Map')}`,
  data: (p) => ({
    mapId: String(p.map ?? ''),
    placeKey: String(p.place ?? ''),
    travelMinutes: Math.max(0, Math.round(num(p.seconds, 0) / 60))
  })
})

registerEffectNode('world.changeWorld', {
  kind: 'travel_map',
  title: (p) => `Travel to ${String(p.world || 'World')}`,
  data: (p) => ({
    targetWorldId: String(p.world ?? ''),
    mapId: String(p.map ?? ''),
    placeKey: String(p.place ?? '')
  })
})

registerEffectNode('world.openShop', {
  kind: 'open_shop',
  title: (p) => String(p.title || 'Shop'),
  data: (p) => ({
    shopTableId: String(p.table ?? ''),
    buyRate: num(p.buyRate, 1),
    sellRate: num(p.sellRate, 0.5)
  })
})

/** A stored trigger action is itself a Storyboard, so using one is a sub-graph call. */
registerEffectNode(USE_TRIGGER_ACTION, {
  kind: 'sub_storyboard',
  title: (p) => `Run Storyboard: ${String(p.action ?? '')}`,
  data: (p) => ({ storyboardId: toId(String(p.action ?? '')) })
})

export function effectToStoryNode(eff: ComponentDef, id: string, x: number, y: number): StoryNode {
  return effectNode(eff, id, x, y)
}

function effectNode(eff: ComponentDef, id: string, x: number, y: number): StoryNode {
  const spec = EFFECT_NODES.get(eff.type)
  if (!spec) return { id, kind: 'chronicle_note', title: eff.type, x, y, data: { text: `Effect: ${eff.type}` } }
  const params = eff as Record<string, unknown>
  return { id, kind: spec.kind, title: spec.title(params), x, y, data: spec.data(params) }
}

const onLane = (effects: ComponentDef[], lane: string): ComponentDef[] =>
  effects.filter((e) => String((e as Record<string, unknown>).on ?? lane) === lane)

interface Wire {
  id: string
  port: string
}

class Build {
  readonly nodes: StoryNode[] = []
  readonly edges: StoryEdge[] = []

  add(node: StoryNode): StoryNode {
    this.nodes.push(node)
    return node
  }

  link(from: Wire, to: string): void {
    this.edges.push({ id: `e_${this.edges.length + 1}`, fromNodeId: from.id, fromPort: from.port, toNodeId: to })
  }

  /** Cards, then effects, then the spoken outcome: the order a legacy outcome resolved in. */
  outcome(
    from: Wire,
    prefix: string,
    row: number,
    opts: { cards?: CardSwap; effects?: ComponentDef[]; text?: string | null; handoffTitle?: string; forceFail?: boolean }
  ): Wire {
    let cur = from
    let col = 1
    const y = 60 + row * 220
    if (opts.cards && hasSwap(opts.cards)) {
      const node = this.add({
        id: `${prefix}_cards`,
        kind: 'card_swap',
        title: 'Card Swap',
        x: COL[Math.min(col, COL.length - 1)],
        y,
        data: { cardSwap: { give: opts.cards.gain, take: opts.cards.lose } }
      })
      this.link(cur, node.id)
      cur = { id: node.id, port: 'next' }
      col += 1
    }
    for (const [idx, eff] of (opts.effects ?? []).entries()) {
      const node = this.add(
        effectNode(eff, `${prefix}_eff_${idx + 1}`, COL[Math.min(col, COL.length - 1)] + idx * 300, y)
      )
      this.link(cur, node.id)
      cur = { id: node.id, port: 'next' }
    }
    if (opts.text?.trim()) {
      const node = this.add({
        id: `${prefix}_out`,
        kind: 'chat_handoff',
        title: opts.handoffTitle ?? 'Outcome',
        x: COL[COL.length - 1],
        y,
        data: { openingPrompt: opts.text.trim(), includeChronicle: true }
      })
      this.link(cur, node.id)
      cur = { id: node.id, port: 'next' }
    }
    if (opts.forceFail && cur.id !== from.id) {
      const node = this.add({
        id: `${prefix}_failed`,
        kind: 'force_result',
        title: 'Still a fail',
        x: COL[COL.length - 1] + 300,
        y,
        data: { forceStatus: 'fail' }
      })
      this.link(cur, node.id)
      cur = { id: node.id, port: 'next' }
    }
    return cur
  }
}

function board(base: {
  id: string
  title: string
  description: string
  tags: string[]
  entryNodeId: string
  build: Build
  presentation?: Storyboard['presentation']
}): Storyboard {
  return {
    id: base.id,
    worldId: '',
    title: base.title,
    description: base.description,
    ...(base.tags.length ? { tags: base.tags } : {}),
    ...(base.presentation ? { presentation: base.presentation } : {}),
    trigger: { on: 'manual', once: false },
    entryNodeId: base.entryNodeId,
    nodes: base.build.nodes,
    edges: base.build.edges,
    updatedAt: Date.now()
  }
}

function decisionNotes(d: StoredDecision): string {
  const who = d.roller === 'player' ? 'the player chooses who rolls' : 'the agent chooses who rolls'
  const shape = d.mode === 'roll' ? `rolled on a d${d.die}` : `the user picks ${d.count} of these`
  return [d.prompt, `Converted from @story_decision:${d.id} — ${shape}, ${who}.`].filter(Boolean).join('\n\n')
}

/** Turns a legacy `@story_decision` into an inline Storyboard graph: every option keeps its roll, its trigger action and its outcome. */
export function convertDecisionToStoryboard(d: StoredDecision): Storyboard {
  const baseId = `sb_${toId(d.id || d.name) || 'decision'}`
  const options: PickOption[] = d.options.length ? d.options : [{ text: 'Outcome 1', roll: NO_ROLL, action: null }]
  const b = new Build()
  const tags = d.tags.length ? [...d.tags] : ['decision']

  const optionEffects = (o: PickOption): ComponentDef[] =>
    o.action ? [{ type: USE_TRIGGER_ACTION, on: PASS_EVENT, action: o.action }] : []

  if (d.mode === 'roll') {
    b.add({
      id: 'roll_branch',
      kind: 'random_branch',
      title: `${d.name} (d${d.die})`,
      x: COL[0],
      y: 140,
      data: {
        options: options.map((o, i) => ({
          id: `opt_${i + 1}`,
          label: o.text.slice(0, 28) || `Roll ${i + 1}`,
          weight: 1
        }))
      }
    })
    options.forEach((o, i) => {
      b.outcome({ id: 'roll_branch', port: `opt:opt_${i + 1}` }, `roll_${i + 1}`, i, {
        effects: optionEffects(o),
        text: `Rolled ${i + 1}: ${o.text}`,
        handoffTitle: `Roll ${i + 1}`
      })
    })
    return board({
      id: baseId,
      title: d.name || 'Converted Decision',
      description: decisionNotes(d),
      tags,
      entryNodeId: 'roll_branch',
      presentation: 'inline',
      build: b
    })
  }

  const choices: StoryScrollChoice[] = options.map((o, i) => ({
    id: `c_${i + 1}`,
    label: o.text,
    ...(o.roll.type === 'check' ? { checkId: o.roll.against, dc: o.roll.dc } : {})
  }))

  b.add({
    id: 'decision_node',
    kind: 'story_scroll',
    title: d.name || 'Decision',
    x: COL[0],
    y: 140,
    data: { subtitle: 'Decision', text: d.prompt || 'Choose how to proceed:', allowDmImprov: false, choices }
  })

  options.forEach((o, i) => {
    const cid = `c_${i + 1}`
    const chosen = `The user chose: ${o.text}`
    if (o.roll.type === 'chance') {
      const chance = b.add({
        id: `chance_${i + 1}`,
        kind: 'chance',
        title: `${o.roll.chance}% Chance`,
        x: COL[1],
        y: 60 + i * 220,
        data: { percent: o.roll.chance }
      })
      b.link({ id: 'decision_node', port: `choice:${cid}` }, chance.id)
      b.outcome({ id: chance.id, port: 'hit' }, `hit_${i + 1}`, i, {
        effects: optionEffects(o),
        text: `${chosen} (${optionRollLabel(o.roll)} — it came off)`,
        handoffTitle: `${o.text.slice(0, 18)} · Hit`
      })
      b.outcome({ id: chance.id, port: 'miss' }, `miss_${i + 1}`, i, {
        text: `${chosen} (${optionRollLabel(o.roll)} — it failed)`,
        handoffTitle: `${o.text.slice(0, 18)} · Miss`
      })
      return
    }
    if (o.roll.type === 'check') {
      b.outcome({ id: 'decision_node', port: `choice:${cid}:pass` }, `pass_${i + 1}`, i, {
        effects: optionEffects(o),
        text: `${chosen} (${optionRollLabel(o.roll)} — passed)`,
        handoffTitle: `${o.text.slice(0, 18)} · Pass`
      })
      b.outcome({ id: 'decision_node', port: `choice:${cid}:fail` }, `fail_${i + 1}`, i, {
        text: `${chosen} (${optionRollLabel(o.roll)} — failed)`,
        handoffTitle: `${o.text.slice(0, 18)} · Fail`
      })
      return
    }
    b.outcome({ id: 'decision_node', port: `choice:${cid}` }, `choice_${i + 1}`, i, {
      effects: optionEffects(o),
      text: chosen,
      handoffTitle: o.text.slice(0, 22) || `Choice ${i + 1}`
    })
  })

  return board({
    id: baseId,
    title: d.name || 'Converted Decision',
    description: decisionNotes(d),
    tags,
    entryNodeId: 'decision_node',
    presentation: 'inline',
    build: b
  })
}

function checkNode(check: ActionCheck, idx: number, attempt: string, x: number, y: number): StoryNode {
  return {
    id: `check_${idx + 1}`,
    kind: 'skill_check',
    title: check.against ? `Check: ${check.against}` : `Check ${idx + 1}`,
    x,
    y,
    data: {
      checkId: check.against || 'perception',
      dc: targetOf(check),
      critBranches: false,
      text: attempt || 'Attempt the action.'
    }
  }
}

/** Turns a legacy `@story_action` into an inline Storyboard graph: every check, its cards, its effects and its own pass/fail text. */
export function convertActionToStoryboard(a: StoredAction): Storyboard {
  const act = a.action
  const baseId = `sb_${toId(a.id || a.name) || 'action'}`
  const b = new Build()
  const checks: ActionCheck[] = act.checks.length
    ? act.checks
    : [{ against: null, difficulty: null, base: null, pass: null, fail: null, passCards: { gain: [], lose: [] }, failCards: { gain: [], lose: [] } }]
  const many = checks.length > 1
  const anyOf = act.needs === 'any'
  const actEffects = actionEffects(act)

  const passWire: Wire[] = []
  const failWire: Wire[] = []
  let entryNodeId: string

  if (many) {
    const root = b.add({
      id: 'attempt',
      kind: 'selector',
      title: anyOf ? 'Any check passes' : 'Every check passes',
      x: COL[0],
      y: 160,
      data: { branchCount: 2 }
    })
    entryNodeId = root.id
    const passPath = b.add({
      id: 'attempt_path',
      kind: 'sequence',
      title: 'Checks, then the outcome',
      x: COL[1],
      y: 160,
      data: { branchCount: 2 }
    })
    b.link({ id: root.id, port: 'try_1' }, passPath.id)
    const group = b.add({
      id: 'checks',
      kind: anyOf ? 'selector' : 'sequence',
      title: anyOf ? 'Try each check' : 'All checks in order',
      x: COL[2],
      y: 160,
      data: { branchCount: checks.length }
    })
    b.link({ id: passPath.id, port: 'step_1' }, group.id)
    checks.forEach((check, i) => {
      const node = b.add(checkNode(check, i, act.attempt, COL[3], 60 + i * 220))
      b.link({ id: group.id, port: `${anyOf ? 'try_' : 'step_'}${i + 1}` }, node.id)
      b.outcome({ id: node.id, port: 'pass' }, `check_${i + 1}_pass`, i, {
        cards: check.passCards,
        effects: onLane(actionEffects(check), PASS_EVENT),
        text: check.pass,
        handoffTitle: `Check ${i + 1} · Pass`
      })
      b.outcome({ id: node.id, port: 'fail' }, `check_${i + 1}_fail`, i + checks.length, {
        cards: check.failCards,
        effects: onLane(actionEffects(check), FAIL_EVENT),
        text: check.fail,
        handoffTitle: `Check ${i + 1} · Fail`,
        forceFail: true
      })
    })
    passWire.push({ id: passPath.id, port: 'step_2' })
    failWire.push({ id: root.id, port: 'try_2' })
  } else {
    const check = checks[0]
    const node = b.add(checkNode(check, 0, act.attempt, COL[0], 160))
    entryNodeId = node.id
    const passTail = b.outcome({ id: node.id, port: 'pass' }, 'check_1_pass', 0, {
      cards: check.passCards,
      effects: onLane(actionEffects(check), PASS_EVENT),
      text: check.pass,
      handoffTitle: 'Check Pass'
    })
    const failTail = b.outcome({ id: node.id, port: 'fail' }, 'check_1_fail', 1, {
      cards: check.failCards,
      effects: onLane(actionEffects(check), FAIL_EVENT),
      text: check.fail,
      handoffTitle: 'Check Fail'
    })
    passWire.push(passTail)
    failWire.push(failTail)
  }

  b.outcome(passWire[0], 'action_pass', many ? checks.length * 2 : 2, {
    cards: act.passCards,
    effects: onLane(actEffects, PASS_EVENT),
    text: act.pass || 'The action succeeded.',
    handoffTitle: 'On Pass'
  })
  b.outcome(failWire[0], 'action_fail', many ? checks.length * 2 + 1 : 3, {
    cards: act.failCards,
    effects: onLane(actEffects, FAIL_EVENT),
    text: act.fail || 'The action failed.',
    handoffTitle: 'On Fail'
  })

  const notes = [
    act.attempt,
    `Converted from @story_action:${a.id} — ${checks.length === 1 ? 'one check' : `${checks.length} checks, ${act.needs === 'any' ? 'any passes' : 'all must pass'}`}${act.by ? `, attempted by ${act.by}` : ''}${act.roller === 'player' ? ', the player rolls' : ''}${act.seconds ? `, takes ${act.seconds}s` : ''}.`
  ]
    .filter(Boolean)
    .join('\n\n')

  return board({
    id: baseId,
    title: a.name || 'Converted Action',
    description: notes,
    tags: a.tags.length ? [...a.tags] : ['action'],
    entryNodeId,
    presentation: 'inline',
    build: b
  })
}

/** Converts a legacy `StoredTriggerAction` into a Storyboard (keeping its existing `.graph` if present, else chaining its flat `.effects`). */
export function convertTriggerActionToGraph(a: StoredTriggerAction, explicitId?: string): Storyboard {
  const id = explicitId || toId(a.id || a.name) || 'trigger'
  const tags = [...new Set(['trigger', ...a.tags])]

  if (a.graph && a.graph.nodes.length > 0) {
    return {
      ...a.graph,
      id,
      worldId: '',
      title: a.name || a.graph.title || 'Trigger Storyboard',
      description: a.description || a.graph.description || '',
      tags,
      updatedAt: Date.now()
    }
  }

  const b = new Build()
  const effects = triggerActionEffects(a)

  effects.forEach((eff, idx) => {
    const node = b.add(effectNode(eff, `eff_${idx + 1}`, 80 + idx * 320, 120))
    if (idx > 0) b.link({ id: `eff_${idx}`, port: 'next' }, node.id)
  })

  if (!b.nodes.length) {
    b.add({ id: 'eff_1', kind: 'chronicle_note', title: a.name || 'Effect', x: 120, y: 120, data: { text: a.name || 'Effect' } })
  }

  return board({
    id,
    title: a.name || 'Trigger Storyboard',
    description: a.description || '',
    tags,
    entryNodeId: b.nodes[0].id,
    build: b
  })
}

/**
 * Folds legacy World Event outcome `effects[]` + `triggerActionIds[]` into an Outcome Storyboard.
 * If an `existingGraph` is already present, chains converted effects first and existing graph second via a `sequence` node.
 */
export function convertEventOutcomeEffectsToGraph(opts: {
  worldId: string
  outcomeId: string
  outcomeLabel: string
  effects: ComponentDef[]
  triggerActionIds: string[]
  existingGraph?: Storyboard | null
  idMap?: ReadonlyMap<string, string>
}): Storyboard {
  const { worldId, outcomeId, outcomeLabel, effects, triggerActionIds, existingGraph, idMap } = opts
  const b = new Build()

  const allEffects: ComponentDef[] = [
    ...effects,
    ...triggerActionIds.map((rawId): ComponentDef => ({
      type: USE_TRIGGER_ACTION,
      action: idMap?.get(rawId) ?? rawId
    }))
  ]

  let firstConvertedId: string | null = null
  let prevId: string | null = null
  allEffects.forEach((eff, idx) => {
    const node = b.add(effectNode(eff, `leg_eff_${idx + 1}`, 80 + idx * 320, 120))
    if (!firstConvertedId) firstConvertedId = node.id
    if (prevId) b.link({ id: prevId, port: 'next' }, node.id)
    prevId = node.id
  })

  if (existingGraph && existingGraph.nodes.length > 0 && firstConvertedId) {
    const seq = b.add({
      id: 'leg_seq_root',
      kind: 'sequence',
      title: 'Outcome Fallout',
      x: 40,
      y: 120,
      data: { branchCount: 2 }
    })
    const prefix = 'prev_'
    for (const n of existingGraph.nodes) {
      b.add({ ...n, id: `${prefix}${n.id}`, x: n.x + 360, y: n.y + 240 })
    }
    for (const e of existingGraph.edges) {
      b.edges.push({
        ...e,
        id: `prev_${e.id}_${b.edges.length + 1}`,
        fromNodeId: `${prefix}${e.fromNodeId}`,
        toNodeId: `${prefix}${e.toNodeId}`
      })
    }
    const existingEntry = `${prefix}${existingGraph.entryNodeId || existingGraph.nodes[0].id}`
    b.link({ id: seq.id, port: 'step_1' }, firstConvertedId)
    b.link({ id: seq.id, port: 'step_2' }, existingEntry)
    return {
      ...existingGraph,
      id: existingGraph.id || `outcome_${toId(outcomeId) || '1'}`,
      worldId,
      title: existingGraph.title || `${outcomeLabel || 'Outcome'} Fallout`,
      entryNodeId: seq.id,
      nodes: b.nodes,
      edges: b.edges,
      updatedAt: Date.now()
    }
  }

  if (existingGraph && existingGraph.nodes.length > 0) {
    return existingGraph
  }

  if (!b.nodes.length) {
    b.add({
      id: 'note_1',
      kind: 'chronicle_note',
      title: 'Outcome Triggered',
      x: 120,
      y: 120,
      data: { text: `${outcomeLabel || 'Outcome'} took effect.` }
    })
  }

  return {
    id: `outcome_${toId(outcomeId) || '1'}`,
    worldId,
    title: `${outcomeLabel || 'Outcome'} Fallout`,
    description: '',
    trigger: { on: 'manual', once: false },
    entryNodeId: b.nodes[0].id,
    nodes: b.nodes,
    edges: b.edges,
    updatedAt: Date.now()
  }
}
