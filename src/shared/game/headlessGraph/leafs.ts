import { interpolateStoryVars, resolveVarOps, type StoryVarOpKind } from '../storyboards'
import { registerHeadlessLeaf } from './registry'
import type { HeadlessRuntime } from './types'

const VALID_STANCES = new Set(['allied', 'friendly', 'neutral', 'unfriendly', 'hostile'])

function parseFlagLiteral(valStr: string): string | number | boolean {
  const trimmed = valStr.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed !== '' && Number.isFinite(Number(trimmed))) return Number(trimmed)
  return trimmed
}

const VAR_OP_RUNNERS: Record<StoryVarOpKind, (key: string, valStr: string, rt: HeadlessRuntime) => void> = {
  clear: (key, _valStr, rt) => {
    delete rt.flags[key]
    rt.mutations.push({ kind: 'clear_flag', flag: key })
  },
  toggle: (key, _valStr, rt) => {
    const toggled = !Boolean(rt.flags[key])
    rt.flags[key] = toggled
    rt.mutations.push({ kind: 'set_flag', flag: key, value: toggled })
  },
  add: (key, valStr, rt) => {
    const res = (Number(rt.flags[key]) || 0) + (Number(valStr) || 0)
    rt.flags[key] = res
    rt.mutations.push({ kind: 'set_flag', flag: key, value: res })
  },
  sub: (key, valStr, rt) => {
    const res = (Number(rt.flags[key]) || 0) - (Number(valStr) || 0)
    rt.flags[key] = res
    rt.mutations.push({ kind: 'set_flag', flag: key, value: res })
  },
  set: (key, valStr, rt) => {
    const parsed = parseFlagLiteral(valStr)
    rt.flags[key] = parsed
    rt.mutations.push({ kind: 'set_flag', flag: key, value: parsed })
  }
}

registerHeadlessLeaf('set_var', (node, rt) => {
  for (const opRow of resolveVarOps(node.data)) {
    const key = opRow.varName.trim()
    if (!key) continue
    const valStr = interpolateStoryVars(opRow.varValue, rt.flags)
    VAR_OP_RUNNERS[opRow.varOp](key, valStr, rt)
  }
})

registerHeadlessLeaf('world_mutation', (node, rt) => {
  if (node.data.mutations?.length) rt.mutations.push(...node.data.mutations)
})

registerHeadlessLeaf('faction_shift', (node, rt) => {
  const d = node.data
  const factionId = d.factionId?.trim()
  if (!factionId) return
  const stance = d.stance && VALID_STANCES.has(d.stance)
    ? (d.stance as 'allied' | 'friendly' | 'neutral' | 'unfriendly' | 'hostile')
    : undefined
  rt.mutations.push({
    kind: 'shift_faction',
    factionId,
    ...(d.powerDelta !== undefined ? { powerDelta: d.powerDelta } : {}),
    ...(stance ? { stance } : {})
  })
  if (d.boardMessage?.trim()) rt.log.push(interpolateStoryVars(d.boardMessage, rt.flags))
})

registerHeadlessLeaf('grant_reward', (node, rt) => {
  const d = node.data
  if (d.itemId?.trim() || (d.gold ?? 0) !== 0) {
    rt.mutations.push({
      kind: 'grant_item',
      itemId: d.itemId?.trim() || '',
      ...(d.quantity ? { quantity: d.quantity } : {}),
      ...(d.gold ? { gold: d.gold } : {})
    })
    if (rt.emitItemEffects) {
      rt.effects.push({
        type: 'action.giveItem',
        item: d.itemId?.trim() || '',
        count: String(d.quantity ?? 1),
        gold: String(d.gold ?? 0)
      })
    }
  }
  if ((d.xp ?? 0) > 0) {
    rt.mutations.push({
      kind: 'award_xp',
      amount: d.xp!,
      ...(d.reason ? { reason: interpolateStoryVars(d.reason, rt.flags) } : {})
    })
  }
  if (d.buffId?.trim()) {
    rt.effects.push({ type: 'action.applyBuff', buff: d.buffId.trim() })
  }
})

registerHeadlessLeaf('atmosphere', (node, rt) => {
  const d = node.data
  rt.mutations.push({
    kind: 'set_atmosphere',
    weather: d.weather || 'clear',
    ...(d.moodPreset ? { moodPreset: d.moodPreset } : {}),
    ...(d.moodStrength !== undefined ? { moodStrength: d.moodStrength } : {}),
    ...(d.ambientTrack ? { ambientTrack: d.ambientTrack } : {})
  })
})

registerHeadlessLeaf('travel_map', (node, rt) => {
  const d = node.data
  if (d.targetWorldId?.trim()) {
    rt.effects.push({
      type: 'world.changeWorld',
      world: d.targetWorldId.trim(),
      map: d.mapId?.trim() || ''
    })
    return
  }
  if (d.mapId?.trim() || d.placeKey?.trim()) {
    rt.effects.push({
      type: 'world.changeMap',
      map: d.mapId?.trim() || '',
      place: d.placeKey?.trim() || '',
      seconds: Math.max(0, d.travelMinutes ?? 0) * 60
    })
  }
})

registerHeadlessLeaf('advance_clock', (node, rt) => {
  const d = node.data
  rt.clockOps.push({
    restKind: d.restKind ?? 'none',
    minutes: Math.max(1, d.clockAdvanceMinutes ?? 60),
    source: node.title || 'Storyboard'
  })
})

registerHeadlessLeaf('spawn_entity', (node, rt) => {
  const monsterId = node.data.monsterId?.trim()
  if (!monsterId) return
  rt.effects.push({
    type: 'world.spawn',
    creature: monsterId,
    count: Math.max(1, node.data.count ?? 1)
  })
})

registerHeadlessLeaf('open_shop', (node, rt) => {
  const d = node.data
  rt.effects.push({
    type: 'world.openShop',
    title: node.title || 'Shop',
    table: d.shopTableId?.trim() || '',
    buyRate: d.buyRate ?? 1,
    sellRate: d.sellRate ?? 0.5
  })
})

registerHeadlessLeaf('open_stage', (node, rt) => {
  const storyboardId = node.data.storyboardId?.trim()
  if (!storyboardId) return
  rt.effects.push({ type: 'world.openStoryboard', storyboardId })
})

registerHeadlessLeaf('move_actor', (node, rt) => {
  const d = node.data
  const actorRef = d.actorRef?.trim()
  const placeKey = d.placeKey?.trim()
  if (!actorRef || !placeKey) return
  rt.mutations.push({
    kind: 'move_npc',
    npcId: actorRef,
    placeKey,
    ...(d.mapId ? { mapId: d.mapId } : {})
  })
})

registerHeadlessLeaf('unlock_knowledge', (node, rt) => {
  const key = node.data.knowledgeKey?.trim()
  if (!key) return
  const flag = `knowledge_${key}`
  rt.flags[flag] = true
  rt.mutations.push({ kind: 'set_flag', flag, value: true })
  if (node.data.text?.trim()) rt.log.push(interpolateStoryVars(node.data.text, rt.flags))
})

registerHeadlessLeaf('chronicle_note', (node, rt) => {
  if (node.data.text?.trim()) rt.log.push(interpolateStoryVars(node.data.text, rt.flags))
})

registerHeadlessLeaf('trigger_damage', (node, rt) => {
  rt.effects.push({
    type: 'action.damage',
    amount: node.data.damageAmount || '10',
    damageType: node.data.damageType || 'piercing'
  })
})

registerHeadlessLeaf('trigger_heal', (node, rt) => {
  rt.effects.push({
    type: 'action.heal',
    amount: node.data.healAmount || '25'
  })
})

registerHeadlessLeaf('trigger_buff', (node, rt) => {
  const buff = node.data.buffId?.trim()
  if (buff) rt.effects.push({ type: 'action.applyBuff', buff })
})

registerHeadlessLeaf('trigger_loot', (node, rt) => {
  const table = node.data.lootTableId?.trim()
  if (table) rt.effects.push({ type: 'world.rollLoot', table })
})

registerHeadlessLeaf('trigger_combat', (node, rt) => {
  rt.effects.push({
    type: 'world.startCombat',
    creature: node.data.monsterId?.trim() || ''
  })
})
