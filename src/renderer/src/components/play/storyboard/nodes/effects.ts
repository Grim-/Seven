import type { WorldMutation } from '@shared/game/mutations'
import { interpolateStoryVars, resolveVarOps } from '@shared/game/storyboards'
import { engine } from '../../../../lib/ipc'
import { failed } from '../../../../lib/notify'
import { setPlayAudioTrack } from '../../../../store/audio'
import { noteFailure } from '../../../../store/problems'
import { toast } from '../../../../store/toasts'
import { applyChatAtmosphere } from '../../../backdrop/backdropActions'
import { registerSideEffectNode } from '../registry'
import { applyStandaloneFlagMutations, applyVarOperation } from '../types'

const VALID_STANCES = new Set(['allied', 'friendly', 'neutral', 'unfriendly', 'hostile'] as const)

registerSideEffectNode('set_var', async (node, ctx) => {
  const ops = resolveVarOps(node.data)
  if (!ops.length) return
  let working = { ...ctx.getLocalFlags() }
  const worldMuts: WorldMutation[] = []

  for (const opRow of ops) {
    const key = opRow.varName.trim()
    if (!key) continue
    const merged = { ...(ctx.host.save?.flags ?? {}), ...working }
    const interpolatedVal = interpolateStoryVars(opRow.varValue, merged)
    const { next, writtenValue } = applyVarOperation(working, key, opRow.varOp, interpolatedVal)
    working = next
    if (!ctx.isStandalone) {
      worldMuts.push(
        writtenValue === null ? { kind: 'clear_flag', flag: key } : { kind: 'set_flag', flag: key, value: writtenValue }
      )
    }
  }

  ctx.replaceLocalFlags(working)
  if (!ctx.isStandalone && worldMuts.length) {
    await engine('worlds.applyMutations', {
      world: ctx.host.world,
      mutations: worldMuts,
      actorSheet: ctx.host.playerSheet
    }).catch(noteFailure('storyboard', `Could not apply variable updates for "${node.title}"`))
  }
})

registerSideEffectNode('card_swap', (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const give = node.data.cardSwap?.give ?? []
  const take = node.data.cardSwap?.take ?? []
  const parts = [
    give.length ? `Gained cards: ${give.join(', ')}` : '',
    take.length ? `Lost cards: ${take.join(', ')}` : '',
    node.data.caption ? interpolateStoryVars(node.data.caption, vars) : ''
  ].filter(Boolean)
  if (parts.length) ctx.recordBeat(`**Card Swap:** ${parts.join(' · ')}`)
})

registerSideEffectNode('audio_cue', (node) => {
  setPlayAudioTrack(node.data.audioAction === 'stop' ? null : (node.data.ambientTrack?.trim() || null))
})

registerSideEffectNode('chronicle_note', (node, ctx) => {
  const text = interpolateStoryVars(node.data.text || '', ctx.getMergedFlags())
  if (text.trim()) ctx.recordBeat(text)
})

registerSideEffectNode('chat_context', (node, ctx) => {
  const vars = ctx.getMergedFlags()
  if (node.data.agentId?.trim()) ctx.chatContext.agentId = node.data.agentId.trim()
  if (node.data.style?.trim()) ctx.chatContext.style = interpolateStoryVars(node.data.style, vars)
  if (node.data.attachRefs?.length) {
    for (const ref of node.data.attachRefs) {
      if (!ctx.chatContext.attachRefs.includes(ref)) ctx.chatContext.attachRefs.push(ref)
    }
  }
  if (node.data.directorNote?.trim()) {
    ctx.chatContext.directorNotes.push(interpolateStoryVars(node.data.directorNote, vars))
  }
})

registerSideEffectNode('atmosphere', async (node, ctx) => {
  if (node.data.ambientTrack?.trim()) setPlayAudioTrack(node.data.ambientTrack.trim())
  if (node.data.weather !== undefined) {
    ctx.setActiveWeather(node.data.weather && node.data.weather !== 'clear' ? node.data.weather : null)
  }
  if (node.data.moodPreset !== undefined) {
    ctx.setActiveMoodScope(
      node.data.moodPreset && node.data.moodPreset !== 'none'
        ? { preset: node.data.moodPreset, strength: node.data.moodStrength ?? 0.35 }
        : null
    )
  }

  ctx.latestAtmosphere = {
    ...(ctx.latestAtmosphere ?? {}),
    ...(node.data.weather !== undefined ? { weather: node.data.weather } : {}),
    ...(node.data.moodPreset !== undefined ? { moodPreset: node.data.moodPreset } : {}),
    ...(node.data.moodStrength !== undefined ? { moodStrength: node.data.moodStrength } : {}),
    ...(node.data.ambientTrack !== undefined ? { ambientTrack: node.data.ambientTrack } : {})
  }

  if (ctx.isStandalone) {
    if (ctx.host.sessionId) {
      await applyChatAtmosphere(ctx.host.sessionId, {
        weather: node.data.weather,
        moodPreset: node.data.moodPreset,
        moodStrength: node.data.moodStrength
      }).catch(failed('Could not apply chat atmosphere'))
    }
    if (node.data.weather || node.data.moodPreset) {
      ctx.recordBeat(`Atmosphere shifts: ${[node.data.weather, node.data.moodPreset].filter(Boolean).join(', ')}`)
    }
    return
  }

  await engine('worlds.applyMutations', {
    world: ctx.host.world,
    mutations: [
      {
        kind: 'set_atmosphere',
        weather: node.data.weather || 'clear',
        ...(node.data.moodPreset ? { moodPreset: node.data.moodPreset } : {}),
        ...(node.data.moodStrength !== undefined ? { moodStrength: node.data.moodStrength } : {}),
        ...(node.data.ambientTrack ? { ambientTrack: node.data.ambientTrack } : {})
      }
    ]
  }).catch(failed('Could not shift atmosphere'))
})

registerSideEffectNode('world_mutation', async (node, ctx) => {
  const muts = node.data.mutations ?? []
  if (ctx.isStandalone) {
    applyStandaloneFlagMutations(muts, ctx.setFlagValue)
    return
  }
  if (muts.length) {
    const res = await engine('worlds.applyMutations', {
      world: ctx.host.world,
      mutations: muts,
      actorSheet: ctx.host.playerSheet
    }).catch(failed('Could not apply storyboard mutations'))
    if (res?.log?.length) toast.info(node.title, res.log.slice(0, 2).join(' · '))
  }
})

registerSideEffectNode('move_actor', async (node, ctx) => {
  if (ctx.isStandalone) return
  const actorRef = node.data.actorRef?.trim()
  const placeKey = node.data.placeKey?.trim()
  if (actorRef && placeKey) {
    await engine('worlds.applyMutations', {
      world: ctx.host.world,
      mutations: [{ kind: 'move_npc', npcId: actorRef, placeKey, ...(node.data.mapId ? { mapId: node.data.mapId } : {}) }]
    }).catch(noteFailure('storyboard', `Could not move actor "${actorRef}"`))
  }
})

registerSideEffectNode('travel_map', async (node, ctx) => {
  if (ctx.isStandalone) return
  const placeKey = node.data.placeKey?.trim()
  const mapId = node.data.mapId?.trim()
  if (placeKey) {
    await engine('worlds.navigatePlace', {
      world: ctx.host.world,
      placeKey,
      ...(node.data.travelMinutes !== undefined ? { travelMinutes: node.data.travelMinutes } : {})
    }).catch(failed('Could not travel to destination'))
  } else if (mapId && ctx.host.save) {
    await engine('saves.travelParty', { id: ctx.host.save.id, map: mapId, place: placeKey || '' }).catch(
      failed('Could not travel party to map')
    )
  }
})

registerSideEffectNode('advance_clock', async (node, ctx) => {
  const { save, playerSheet } = ctx.host
  if (ctx.isStandalone || !save) return
  const sheets = save.party?.length ? save.party : playerSheet ? [playerSheet] : []
  if (node.data.restKind === 'short') {
    await engine('saves.shortRest', { id: save.id, sheets, hitDice: {} }).catch(failed('Short rest failed'))
  } else if (node.data.restKind === 'long') {
    await engine('saves.longRest', { id: save.id, sheets }).catch(failed('Long rest failed'))
  } else {
    const mins = Math.max(1, node.data.clockAdvanceMinutes ?? 60)
    await engine('saves.advance', { id: save.id, seconds: mins * 60, source: node.title, sheets }).catch(
      failed('Could not advance clock')
    )
  }
})

registerSideEffectNode('grant_reward', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const muts: WorldMutation[] = []
  const itemId = node.data.itemId?.trim()
  const gold = node.data.gold ?? 0
  const xp = node.data.xp ?? 0

  if (itemId || gold !== 0) {
    muts.push({
      kind: 'grant_item',
      itemId: itemId || '',
      ...(node.data.quantity ? { quantity: node.data.quantity } : {}),
      ...(gold !== 0 ? { gold } : {})
    })
  }
  if (xp > 0) {
    muts.push({
      kind: 'award_xp',
      amount: xp,
      ...(node.data.reason ? { reason: interpolateStoryVars(node.data.reason, vars) } : {})
    })
  }

  const summary = [itemId ? `${node.data.quantity ?? 1}× ${itemId}` : '', gold ? `${gold}g` : '', xp ? `${xp} XP` : '']
    .filter(Boolean)
    .join(', ')
  if (summary) {
    ctx.recordBeat(`**Reward:** ${summary}${node.data.reason ? ` (${interpolateStoryVars(node.data.reason, vars)})` : ''}`)
  }

  if (!ctx.isStandalone && muts.length) {
    const res = await engine('worlds.applyMutations', {
      world: ctx.host.world,
      mutations: muts,
      actorSheet: ctx.host.playerSheet
    }).catch(failed('Could not grant reward'))
    if (res?.log?.length) toast.success(node.title, res.log.slice(0, 2).join(' · '))
  }
})

registerSideEffectNode('faction_shift', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const factionId = node.data.factionId?.trim()
  const boardMsg = node.data.boardMessage ? interpolateStoryVars(node.data.boardMessage, vars).trim() : ''
  if (boardMsg) ctx.recordBeat(`**Faction Shift:** ${boardMsg}`)
  if (ctx.isStandalone) return

  if (factionId) {
    const st = node.data.stance
    const stance = st && VALID_STANCES.has(st as 'neutral') ? (st as 'allied' | 'friendly' | 'neutral' | 'unfriendly' | 'hostile') : undefined
    await engine('worlds.applyMutations', {
      world: ctx.host.world,
      mutations: [
        {
          kind: 'shift_faction',
          factionId,
          ...(node.data.powerDelta !== undefined ? { powerDelta: node.data.powerDelta } : {}),
          ...(stance ? { stance } : {})
        }
      ]
    }).catch(failed('Could not shift faction'))
  }
  if (boardMsg) {
    await engine('worlds.post', { id: ctx.host.world, author: node.title, to: 'ALL', message: boardMsg }).catch(
      noteFailure('storyboard', 'Could not post faction shift to board')
    )
  }
})

registerSideEffectNode('unlock_knowledge', async (node, ctx) => {
  const kKey = node.data.knowledgeKey?.trim()
  const note = node.data.text ? interpolateStoryVars(node.data.text, ctx.getMergedFlags()).trim() : ''
  if (note) ctx.recordBeat(`**Discovered:** ${note}`)
  if (kKey) ctx.setFlagValue(`knowledge_${kKey}`, true)
  if (!ctx.isStandalone && note) {
    await engine('worlds.post', { id: ctx.host.world, author: 'Chronicle', to: 'ALL', message: note }).catch(
      noteFailure('storyboard', 'Could not post chronicle discovery')
    )
  }
})

registerSideEffectNode('spawn_entity', async (node, ctx) => {
  if (ctx.isStandalone) return
  const monsterId = node.data.monsterId?.trim()
  const mapId = node.data.mapId?.trim() || Object.keys(ctx.host.save?.stand ?? {})[0] || ''
  if (!monsterId || !mapId) return

  const count = Math.max(1, Math.min(12, node.data.count ?? 1))
  const baseX = node.data.targetX ?? 320
  const baseY = node.data.targetY ?? 320
  for (let i = 0; i < count; i += 1) {
    await engine('saves.spawnBlueprint', {
      world: ctx.host.world,
      map: mapId,
      source: monsterId,
      id: `${monsterId}_${Date.now()}_${i}`,
      name: node.title || monsterId,
      faction: node.data.factionId?.trim() || 'hostile',
      at: { x: baseX + i * 36, y: baseY }
    }).catch(noteFailure('storyboard', `Could not spawn "${monsterId}"`))
  }
  toast.info('Spawned', `${count}× ${monsterId}`)
})
