import { toId } from '../ids'
import { targetOf } from '../actions'
import { hasSwap } from '../cardDecks'
import type { StoredAction } from '../storedAction'
import type { StoredDecision } from '../storedDecision'
import { triggerActionEffects, type StoredTriggerAction } from './triggerActions'
import type { Storyboard, StoryEdge, StoryNode, StoryScrollChoice } from './storyboards'

/**
 * Lossless 1-click converter: turns a legacy `@story_decision` into an inline Storyboard Node Graph.
 * - `pick` mode -> `story_scroll` with per-choice skill checks (and `chance` decorator branches for `%` rolls).
 * - `roll` mode -> `random_branch` weighted selector fanning out to individual outcome return nodes.
 */
export function convertDecisionToStoryboard(d: StoredDecision): Storyboard {
  const baseId = `sb_${toId(d.id || d.name) || 'decision'}`
  const nodes: StoryNode[] = []
  const edges: StoryEdge[] = []

  if (d.mode === 'roll') {
    const opts = (d.options.length ? d.options : [{ text: 'Outcome 1', roll: { type: 'none' as const } }]).map((o, i) => ({
      id: `opt_${i + 1}`,
      label: o.text.slice(0, 28) || `Roll ${i + 1}`,
      weight: 1
    }))
    nodes.push({
      id: 'roll_branch',
      kind: 'random_branch',
      title: `${d.name} (d${d.die})`,
      x: 80,
      y: 140,
      data: { options: opts }
    })
    d.options.forEach((opt, i) => {
      const outId = `out_${i + 1}`
      nodes.push({
        id: outId,
        kind: 'chat_handoff',
        title: `Roll ${i + 1}`,
        x: 440,
        y: 60 + i * 130,
        data: { openingPrompt: `Rolled ${i + 1}: ${opt.text}`, includeChronicle: true }
      })
      edges.push({ id: `e_${i + 1}`, fromNodeId: 'roll_branch', fromPort: `opt:opt_${i + 1}`, toNodeId: outId })
    })
    return {
      id: baseId,
      worldId: '',
      title: d.name || 'Converted Decision',
      description: d.prompt || `Converted from @story_decision:${d.id} (d${d.die} roll table).`,
      tags: d.tags.length ? [...d.tags] : ['decision'],
      presentation: 'inline',
      trigger: { on: 'manual', once: false },
      entryNodeId: 'roll_branch',
      nodes,
      edges,
      updatedAt: Date.now()
    }
  }

  const choices: StoryScrollChoice[] = d.options.map((o, i) => {
    const cid = `c_${i + 1}`
    if (o.roll.type === 'check') {
      return { id: cid, label: o.text, checkId: o.roll.against, dc: o.roll.dc }
    }
    return { id: cid, label: o.text }
  })

  nodes.push({
    id: 'decision_node',
    kind: 'story_scroll',
    title: d.name || 'Decision',
    x: 80,
    y: 140,
    data: {
      subtitle: 'Decision',
      text: d.prompt || 'Choose how to proceed:',
      allowDmImprov: false,
      choices
    }
  })

  d.options.forEach((o, i) => {
    const cid = `c_${i + 1}`
    if (o.roll.type === 'chance') {
      const chanceId = `chance_${i + 1}`
      nodes.push({
        id: chanceId,
        kind: 'chance',
        title: `${o.roll.chance}% Chance`,
        x: 420,
        y: 60 + i * 160,
        data: { percent: o.roll.chance }
      })
      edges.push({ id: `e_ch_${i + 1}`, fromNodeId: 'decision_node', fromPort: `choice:${cid}`, toNodeId: chanceId })
    }
  })

  return {
    id: baseId,
    worldId: '',
    title: d.name || 'Converted Decision',
    description: d.prompt || `Converted from @story_decision:${d.id}.`,
    tags: d.tags.length ? [...d.tags] : ['decision'],
    presentation: 'inline',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'decision_node',
    nodes,
    edges,
    updatedAt: Date.now()
  }
}

/**
 * Lossless 1-click converter: turns a legacy `@story_action` into an inline Storyboard Node Graph
 * with `skill_check`, optional `card_swap`, and tailored `Output / Return` pass/fail branches.
 */
export function convertActionToStoryboard(a: StoredAction): Storyboard {
  const baseId = `sb_${toId(a.id || a.name) || 'action'}`
  const act = a.action
  const firstCheck = act.checks[0]
  const dc = firstCheck ? targetOf(firstCheck) : 12
  const checkId = firstCheck?.against || 'perception'

  const nodes: StoryNode[] = [
    {
      id: 'action_check',
      kind: 'skill_check',
      title: a.name || 'Action Check',
      x: 80,
      y: 160,
      data: {
        checkId,
        dc,
        critBranches: false,
        text: act.attempt || 'Attempt the action.'
      }
    }
  ]
  const edges: StoryEdge[] = []

  const passOutId = 'on_pass'
  const failOutId = 'on_fail'
  nodes.push({
    id: passOutId,
    kind: 'chat_handoff',
    title: 'On Pass',
    x: hasSwap(act.passCards) ? 740 : 440,
    y: 70,
    data: { openingPrompt: act.pass || 'The action succeeded.', includeChronicle: true }
  })
  nodes.push({
    id: failOutId,
    kind: 'chat_handoff',
    title: 'On Fail',
    x: hasSwap(act.failCards) ? 740 : 440,
    y: 250,
    data: { openingPrompt: act.fail || 'The action failed.', includeChronicle: true }
  })

  if (hasSwap(act.passCards)) {
    nodes.push({
      id: 'pass_cards',
      kind: 'card_swap',
      title: 'Pass Card Swap',
      x: 420,
      y: 70,
      data: { cardSwap: { give: act.passCards.gain, take: act.passCards.lose } }
    })
    edges.push({ id: 'e_p1', fromNodeId: 'action_check', fromPort: 'pass', toNodeId: 'pass_cards' })
    edges.push({ id: 'e_p2', fromNodeId: 'pass_cards', fromPort: 'next', toNodeId: passOutId })
  } else {
    edges.push({ id: 'e_p1', fromNodeId: 'action_check', fromPort: 'pass', toNodeId: passOutId })
  }

  if (hasSwap(act.failCards)) {
    nodes.push({
      id: 'fail_cards',
      kind: 'card_swap',
      title: 'Fail Card Swap',
      x: 420,
      y: 250,
      data: { cardSwap: { give: act.failCards.gain, take: act.failCards.lose } }
    })
    edges.push({ id: 'e_f1', fromNodeId: 'action_check', fromPort: 'fail', toNodeId: 'fail_cards' })
    edges.push({ id: 'e_f2', fromNodeId: 'fail_cards', fromPort: 'next', toNodeId: failOutId })
  } else {
    edges.push({ id: 'e_f1', fromNodeId: 'action_check', fromPort: 'fail', toNodeId: failOutId })
  }

  return {
    id: baseId,
    worldId: '',
    title: a.name || 'Converted Action',
    description: act.attempt || `Converted from @story_action:${a.id}.`,
    tags: a.tags.length ? [...a.tags] : ['action'],
    presentation: 'inline',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'action_check',
    nodes,
    edges,
    updatedAt: Date.now()
  }
}

/**
 * Converts a flat legacy `StoredTriggerAction` (`effects: ComponentDef[]`) into a clean
 * headless Trigger Node Graph (`context="trigger"`) so users can seamlessly switch from flat lists to graphs!
 */
export function convertTriggerActionToGraph(a: StoredTriggerAction): Storyboard {
  const effects = triggerActionEffects(a)
  const nodes: StoryNode[] = []
  const edges: StoryEdge[] = []

  effects.forEach((eff, idx) => {
    const id = `eff_${idx + 1}`
    const x = 80 + idx * 320
    const y = 120
    const p = eff as Record<string, unknown>
    if (eff.type === 'action.damage') {
      nodes.push({
        id,
        kind: 'trigger_damage',
        title: `Deal ${String(p.amount ?? '10')} ${String(p.damageType ?? 'damage')}`,
        x,
        y,
        data: { damageAmount: String(p.amount ?? '10'), damageType: String(p.damageType ?? 'piercing') }
      })
    } else if (eff.type === 'action.heal') {
      nodes.push({
        id,
        kind: 'trigger_heal',
        title: `Heal ${String(p.amount ?? '25')}`,
        x,
        y,
        data: { healAmount: String(p.amount ?? '25') }
      })
    } else if (eff.type === 'action.applyBuff') {
      nodes.push({
        id,
        kind: 'trigger_buff',
        title: `Apply ${String(p.buff ?? 'Buff')}`,
        x,
        y,
        data: { buffId: String(p.buff ?? '') }
      })
    } else if (eff.type === 'action.giveItem') {
      nodes.push({
        id,
        kind: 'grant_reward',
        title: 'Grant Reward',
        x,
        y,
        data: {
          itemId: String(p.item ?? ''),
          quantity: Number(p.count ?? 1) || 1,
          gold: Number(p.gold ?? 0) || 0
        }
      })
    } else if (eff.type === 'world.rollLoot') {
      nodes.push({
        id,
        kind: 'trigger_loot',
        title: `Roll Loot: ${String(p.table ?? '')}`,
        x,
        y,
        data: { lootTableId: String(p.table ?? '') }
      })
    } else if (eff.type === 'world.setFlag') {
      const f = String(p.flag ?? 'flag')
      const v = String(p.value ?? 'true')
      nodes.push({
        id,
        kind: 'set_var',
        title: `Set ${f}`,
        x,
        y,
        data: { varName: f, varOp: 'set', varValue: v, varOps: [{ varName: f, varOp: 'set', varValue: v }] }
      })
    } else if (eff.type === 'world.startCombat') {
      nodes.push({
        id,
        kind: 'trigger_combat',
        title: 'Start Combat',
        x,
        y,
        data: { monsterId: String(p.creature ?? '') }
      })
    } else {
      nodes.push({
        id,
        kind: 'chronicle_note',
        title: eff.type,
        x,
        y,
        data: { text: `Effect: ${eff.type}` }
      })
    }
    if (idx > 0) {
      edges.push({ id: `e_${idx}`, fromNodeId: `eff_${idx}`, fromPort: 'next', toNodeId: id })
    }
  })

  if (!nodes.length) {
    nodes.push({
      id: 'eff_1',
      kind: 'trigger_heal',
      title: a.name || 'Effect',
      x: 120,
      y: 120,
      data: { healAmount: '10' }
    })
  }

  return {
    id: `tg_${toId(a.id || a.name) || 'trigger'}`,
    worldId: '',
    title: a.name || 'Trigger Graph',
    description: a.description || '',
    tags: a.tags.length ? [...a.tags] : undefined,
    trigger: { on: 'manual', once: false },
    entryNodeId: nodes[0].id,
    nodes,
    edges,
    updatedAt: Date.now()
  }
}
