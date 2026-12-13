import { resolveLegacyAudioPatch } from '@shared/audio'
import type { ComponentDef } from '@shared/game/core'
import type { WorldMutation } from '@shared/game/mutations'
import {
  interpolateStoryVars,
  resolveDynamicActorTargets,
  resolveVarOps
} from '@shared/game/storyboards'
import { engine } from '../../../../lib/ipc'
import { failed } from '../../../../lib/notify'
import { applyStageAudio } from '../../../../store/audio'
import { noteFailure } from '../../../../store/problems'
import { toast } from '../../../../store/toasts'
import { applyChatAtmosphere } from '../../../backdrop/backdropActions'
import { triggerOutcomeVfx } from '../../../vfx'
import { playViewEvents } from '../../viewActs'
import { registerSideEffectNode, registerStoryNode } from '../registry'
import { applyStandaloneFlagMutations, applyVarOperation, type ExecutionContext } from '../types'

const VALID_STANCES = new Set(['allied', 'friendly', 'neutral', 'unfriendly', 'hostile'] as const)

function formatActorRefLink(sheet: string): string {
  const clean = sheet.replace(/^@sheet:/, '').trim()
  return clean ? `@sheet:${clean}` : 'Actor'
}

async function runStoryboardEffectDefs(
  ctx: ExecutionContext,
  title: string,
  defs: ComponentDef[],
  actorRef?: string
): Promise<void> {
  if (!defs.length) return
  const resolvedTargets = resolveDynamicActorTargets(actorRef || '@player', {
    playerSheet: ctx.host.playerSheet,
    party: ctx.host.save?.party,
    flags: ctx.getMergedFlags(),
    seed: title
  })
  const sheets = resolvedTargets.length ? resolvedTargets : [ctx.host.playerSheet || '']
  const allSummaries: string[] = []
  for (const rawSheet of sheets) {
    const sheet = rawSheet.replace(/^@sheet:/, '').trim()
    if (sheet) ctx.addEntityRef(`@sheet:${sheet}`)
    const targetRef = sheet ? { sheet } : null
    const done = await engine('effects.run', {
      defs,
      user: targetRef,
      target: targetRef,
      world: ctx.isStandalone ? null : ctx.effectiveWorld
    }).catch(failed(`Could not run ${title}`))
    if (!done) continue
    triggerOutcomeVfx(done, [sheet ? `sheet:${sheet}` : null])
    if (done.view.length && !ctx.isStandalone) {
      await playViewEvents(done.view, title, ctx.effectiveWorld)
    }
    allSummaries.push(...done.results.map((r) => r.line), ...done.lines)
  }
  const summary = allSummaries.filter(Boolean)
  if (summary.length) {
    ctx.recordBeat(`**${title}:** ${summary.join(' · ')}`)
    toast.info(title, summary.slice(0, 2).join(' · '))
  }
}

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
      world: ctx.effectiveWorld,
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
  const patch = resolveLegacyAudioPatch(node.data.audio, node.data.ambientTrack, node.data.audioAction)
  if (patch) applyStageAudio(patch)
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
  const audioPatch = resolveLegacyAudioPatch(node.data.audio, node.data.ambientTrack)
  if (audioPatch) applyStageAudio(audioPatch)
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
    ...(node.data.ambientTrack !== undefined ? { ambientTrack: node.data.ambientTrack } : {}),
    ...(node.data.effects?.length ? { effects: node.data.effects } : {})
  }

  if (ctx.isStandalone) {
    if (ctx.host.sessionId) {
      await applyChatAtmosphere(ctx.host.sessionId, {
        weather: node.data.weather,
        moodPreset: node.data.moodPreset,
        moodStrength: node.data.moodStrength,
        ...(node.data.effects?.length ? { effects: node.data.effects } : {}),
        ...(audioPatch ? { audio: audioPatch } : {})
      }).catch(failed('Could not apply chat atmosphere'))
    }
    if (node.data.weather || node.data.moodPreset) {
      ctx.recordBeat(`Atmosphere shifts: ${[node.data.weather, node.data.moodPreset].filter(Boolean).join(', ')}`)
    }
    return
  }

  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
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
      world: ctx.effectiveWorld,
      mutations: muts,
      actorSheet: ctx.host.playerSheet
    }).catch(failed('Could not apply storyboard mutations'))
    if (res?.log?.length) toast.info(node.title, res.log.slice(0, 2).join(' · '))
  }
})

registerSideEffectNode('update_place', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const placeKey = node.data.placeKey?.trim()
  if (!placeKey) return
  ctx.addEntityRef(`@place:${placeKey}`)
  const now = node.data.placeNow ? interpolateStoryVars(node.data.placeNow, vars) : undefined
  const looks = node.data.placeLooks ? interpolateStoryVars(node.data.placeLooks, vars) : undefined
  ctx.recordBeat(`**Place Updated:** @place:${placeKey}${now ? ` — ${now}` : ''}`)
  if (ctx.isStandalone) return
  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
    mutations: [{ kind: 'update_place', placeKey, ...(now !== undefined ? { now } : {}), ...(looks !== undefined ? { looks } : {}) }]
  }).catch(failed('Could not update place'))
})

registerSideEffectNode('update_region', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const regionKey = node.data.regionKey?.trim()
  if (!regionKey) return
  ctx.addEntityRef(`@region:${regionKey}`)
  const summary = node.data.regionSummary ? interpolateStoryVars(node.data.regionSummary, vars) : undefined
  ctx.recordBeat(`**Region Updated:** @region:${regionKey}${summary ? ` — ${summary}` : ''}`)
  if (ctx.isStandalone) return
  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
    mutations: [{ kind: 'update_region', regionKey, ...(summary !== undefined ? { summary } : {}) }]
  }).catch(failed('Could not update region'))
})

registerSideEffectNode('set_object_flag', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const mapId = node.data.mapId?.trim() || Object.keys(ctx.host.save?.stand ?? {})[0] || ''
  const objectId = node.data.objectId?.trim()
  const flag = node.data.flag?.trim()
  if (!objectId || !flag) return
  const raw = interpolateStoryVars(node.data.varValue ?? 'true', vars).trim()
  const value: string | number | boolean =
    raw === 'true' ? true : raw === 'false' ? false : raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw
  ctx.recordBeat(`**Object Flag:** ${objectId}.${flag} = ${String(value)}`)
  if (ctx.isStandalone || !mapId) return
  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
    mutations: [{ kind: 'set_object_flag', mapId, objectId, flag, value }]
  }).catch(failed('Could not update map object flag'))
})

registerSideEffectNode('toggle_map_layer', async (node, ctx) => {
  const mapId = node.data.mapId?.trim() || Object.keys(ctx.host.save?.stand ?? {})[0] || ''
  const layerId = node.data.layerId?.trim()
  if (!layerId) return
  const visible = node.data.layerVisible !== false
  ctx.recordBeat(`**Map Layer:** ${layerId} → ${visible ? 'shown' : 'hidden'}`)
  if (ctx.isStandalone || !mapId) return
  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
    mutations: [
      {
        kind: 'toggle_map_layer',
        mapId,
        layerId,
        visible,
        ...(typeof node.data.layerSolid === 'boolean' ? { solid: node.data.layerSolid } : {})
      }
    ]
  }).catch(failed('Could not toggle map layer'))
})

registerSideEffectNode('log_almanac', async (node, ctx) => {
  const text = interpolateStoryVars(node.data.text || '', ctx.getMergedFlags()).trim()
  if (!text) return
  ctx.recordBeat(`**Almanac:** ${text}`)
  if (ctx.isStandalone) return
  await engine('worlds.post', { id: ctx.effectiveWorld, author: node.title || 'Almanac', to: 'ALL', message: text }).catch(
    noteFailure('storyboard', 'Could not post to World Almanac')
  )
})

registerSideEffectNode('run_trigger_action', async (node, ctx) => {
  const actionId = node.data.triggerActionId?.trim()
  if (!actionId) return
  if (ctx.isStandalone) {
    ctx.recordBeat(`**Trigger Action:** Executed ${actionId}`)
    return
  }
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.useTriggerAction', action: actionId }], node.data.actorRef)
})

registerSideEffectNode('fire_event', async (node, ctx) => {
  const eventId = node.data.eventId?.trim()
  if (!eventId) return
  ctx.recordBeat(`**World Event Activated:** ${eventId}`)
  if (ctx.isStandalone) return
  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
    mutations: [{ kind: 'activate_event', eventId }]
  }).catch(failed('Could not activate world event'))
})

registerSideEffectNode('emit_event', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const name = interpolateStoryVars(node.data.emitEventName || '', vars).trim()
  if (!name) return
  const payload = node.data.emitEventPayload ? interpolateStoryVars(node.data.emitEventPayload, vars) : ''
  ctx.recordBeat(`**Signal Emitted:** ${name}${payload ? ` (${payload})` : ''}`)
  if (ctx.isStandalone) return
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'world.emitEvent', event: name, payload }])
})

registerSideEffectNode('control_spawner', async (node, ctx) => {
  const spawner = node.data.spawnerId?.trim()
  if (!spawner) return
  const action = node.data.spawnerAction ?? 'trigger'
  const map = node.data.mapId?.trim() || ''
  ctx.recordBeat(`**Spawner (${action}):** ${spawner}`)
  if (ctx.isStandalone) return
  if (action === 'reset') {
    await runStoryboardEffectDefs(ctx, node.title, [{ type: 'world.resetSpawner', spawner, map }])
  } else {
    await runStoryboardEffectDefs(ctx, node.title, [{ type: 'world.controlSpawner', spawner, action, map }])
  }
})

registerSideEffectNode('faction_authority', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const factionId = node.data.factionId?.trim()
  if (!factionId) return
  ctx.addEntityRef(`@faction:${factionId}`)
  const action = node.data.authorityAction ?? 'grant'
  const targets = resolveDynamicActorTargets(node.data.actorRef || '@player', {
    playerSheet: ctx.host.playerSheet,
    party: ctx.host.save?.party,
    flags: vars,
    seed: node.id
  })
  const actorSheet = (targets[0] ?? ctx.host.playerSheet ?? '').replace(/^@sheet:/, '').trim()
  if (actorSheet) ctx.addEntityRef(`@sheet:${actorSheet}`)
  const title = interpolateStoryVars(node.data.authorityTitle || 'Commander', vars)
  const rank = node.data.authorityRank ?? 'officer'
  ctx.recordBeat(
    action === 'grant'
      ? `**Authority Granted:** ${formatActorRefLink(actorSheet)} named ${title} (${rank}) in @faction:${factionId}`
      : `**Authority Revoked:** ${formatActorRefLink(actorSheet)} in @faction:${factionId}`
  )
  if (ctx.isStandalone) return
  const mut: WorldMutation =
    action === 'grant'
      ? { kind: 'grant_faction_authority', factionId, title, rank, ...(actorSheet ? { actorSheet } : {}) }
      : { kind: 'revoke_faction_authority', factionId, ...(actorSheet ? { actorSheet } : {}) }
  await engine('worlds.applyMutations', {
    world: ctx.effectiveWorld,
    mutations: [mut],
    actorSheet: actorSheet || ctx.host.playerSheet
  }).catch(failed('Could not update faction authority'))
})

registerSideEffectNode('move_actor', async (node, ctx) => {
  const placeKey = node.data.placeKey?.trim()
  if (!placeKey) return
  ctx.addEntityRef(`@place:${placeKey}`)
  const targets = resolveDynamicActorTargets(node.data.actorRef, {
    playerSheet: ctx.host.playerSheet,
    party: ctx.host.save?.party,
    flags: ctx.getMergedFlags(),
    seed: node.id
  })
  for (const rawRef of targets) {
    const actorRef = rawRef.replace(/^@sheet:/, '').trim()
    if (actorRef) ctx.addEntityRef(`@sheet:${actorRef}`)
    if (ctx.isStandalone) {
      ctx.recordBeat(`**Moved:** ${formatActorRefLink(actorRef)} → @place:${placeKey}`)
      continue
    }
    await engine('worlds.applyMutations', {
      world: ctx.effectiveWorld,
      mutations: [{ kind: 'move_npc', npcId: actorRef, placeKey, ...(node.data.mapId ? { mapId: node.data.mapId } : {}) }]
    }).catch(noteFailure('storyboard', `Could not move actor "${actorRef}"`))
  }
})

registerSideEffectNode('travel_map', async (node, ctx) => {
  const targetWorldId = node.data.targetWorldId?.trim()
  const placeKey = node.data.placeKey?.trim()
  const mapId = node.data.mapId?.trim()
  if (placeKey) ctx.addEntityRef(`@place:${placeKey}`)
  if (targetWorldId) ctx.addEntityRef(`@world:${targetWorldId}`)
  if (ctx.isStandalone) return
  if (targetWorldId && targetWorldId !== ctx.effectiveWorld) {
    await runStoryboardEffectDefs(
      ctx,
      node.title,
      [{ type: 'world.changeWorld', world: targetWorldId, map: mapId || '' }]
    )
    return
  }
  if (placeKey) {
    await engine('worlds.navigatePlace', {
      world: ctx.effectiveWorld,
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
  if (itemId) ctx.addEntityRef(`@item:${itemId}`)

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

  const summary = [itemId ? `${node.data.quantity ?? 1}× @item:${itemId}` : '', gold ? `${gold}g` : '', xp ? `${xp} XP` : '']
    .filter(Boolean)
    .join(', ')
  if (summary) {
    ctx.recordBeat(`**Reward:** ${summary}${node.data.reason ? ` (${interpolateStoryVars(node.data.reason, vars)})` : ''}`)
  }

  if (!ctx.isStandalone && muts.length) {
    const targets = resolveDynamicActorTargets(node.data.actorRef || '@player', {
      playerSheet: ctx.host.playerSheet,
      party: ctx.host.save?.party,
      flags: vars,
      seed: node.id
    })
    const targetSheet = (targets[0] ?? ctx.host.playerSheet ?? '').replace(/^@sheet:/, '').trim()
    const res = await engine('worlds.applyMutations', {
      world: ctx.effectiveWorld,
      mutations: muts,
      actorSheet: targetSheet || ctx.host.playerSheet
    }).catch(failed('Could not grant reward'))
    if (res?.log?.length) toast.success(node.title, res.log.slice(0, 2).join(' · '))
  }
})

registerSideEffectNode('faction_shift', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const factionId = node.data.factionId?.trim()
  if (factionId) ctx.addEntityRef(`@faction:${factionId}`)
  const boardMsg = node.data.boardMessage ? interpolateStoryVars(node.data.boardMessage, vars).trim() : ''
  if (boardMsg) ctx.recordBeat(`**Faction Shift (@faction:${factionId || 'world'}):** ${boardMsg}`)
  if (ctx.isStandalone) return

  if (factionId) {
    const st = node.data.stance
    const stance = st && VALID_STANCES.has(st as 'neutral') ? (st as 'allied' | 'friendly' | 'neutral' | 'unfriendly' | 'hostile') : undefined
    await engine('worlds.applyMutations', {
      world: ctx.effectiveWorld,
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
    await engine('worlds.post', { id: ctx.effectiveWorld, author: node.title, to: 'ALL', message: boardMsg }).catch(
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
    await engine('worlds.post', { id: ctx.effectiveWorld, author: 'Chronicle', to: 'ALL', message: note }).catch(
      noteFailure('storyboard', 'Could not post chronicle discovery')
    )
  }
})

registerSideEffectNode('spawn_entity', async (node, ctx) => {
  const monsterId = node.data.monsterId?.trim()
  if (monsterId) ctx.addEntityRef(`@monster:${monsterId}`)
  if (ctx.isStandalone) return
  const mapId = node.data.mapId?.trim() || Object.keys(ctx.host.save?.stand ?? {})[0] || ''
  if (!monsterId || !mapId) return

  const count = Math.max(1, Math.min(12, node.data.count ?? 1))
  const baseX = node.data.targetX ?? 320
  const baseY = node.data.targetY ?? 320
  for (let i = 0; i < count; i += 1) {
    await engine('saves.spawnBlueprint', {
      world: ctx.effectiveWorld,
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

registerSideEffectNode('trigger_damage', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const amount = interpolateStoryVars(node.data.damageAmount || '10', vars)
  const damageType = interpolateStoryVars(node.data.damageType || 'piercing', vars)
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** Deals ${amount} ${damageType} damage.`)
    return
  }
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.damage', amount, damageType }], node.data.actorRef)
})

registerSideEffectNode('trigger_heal', async (node, ctx) => {
  const amount = interpolateStoryVars(node.data.healAmount || '25', ctx.getMergedFlags())
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** Restores ${amount} HP.`)
    return
  }
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.heal', amount }], node.data.actorRef)
})

registerSideEffectNode('trigger_buff', async (node, ctx) => {
  const buff = node.data.buffId?.trim()
  if (!buff) return
  const action = node.data.buffAction ?? 'apply'
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** ${action} buff "${buff}".`)
    return
  }
  if (action === 'remove') {
    await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.removeBuff', buff }], node.data.actorRef)
  } else if (action === 'remove_stacks') {
    await runStoryboardEffectDefs(
      ctx,
      node.title,
      [{ type: 'action.removeStacks', buff, stacks: String(node.data.buffStacks ?? 1) }],
      node.data.actorRef
    )
  } else if (action === 'extend') {
    await runStoryboardEffectDefs(
      ctx,
      node.title,
      [{ type: 'action.buffTime', buff, delta: String(node.data.buffRounds ?? 2) }],
      node.data.actorRef
    )
  } else {
    await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.applyBuff', buff }], node.data.actorRef)
  }
})

registerSideEffectNode('char_stat', async (node, ctx) => {
  const stat = node.data.statKey?.trim()
  if (!stat) return
  const mode = node.data.statAction ?? 'modify'
  const delta = interpolateStoryVars(node.data.statDelta || '+1', ctx.getMergedFlags())
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** ${mode === 'refill' ? `Refilled ${stat}` : `${stat} ${delta}`}.`)
    return
  }
  if (mode === 'refill') {
    await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.refill', resource: stat }], node.data.actorRef)
  } else {
    await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.modifyStat', stat, delta }], node.data.actorRef)
  }
})

registerSideEffectNode('char_inventory', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const item = node.data.itemId?.trim() || ''
  const count = String(Math.max(1, node.data.quantity ?? 1))
  const gold = String(Math.max(0, node.data.gold ?? 0))
  const mode = node.data.inventoryAction ?? 'give'
  if (item) ctx.addEntityRef(`@item:${item}`)
  const note = node.data.reason ? ` (${interpolateStoryVars(node.data.reason, vars)})` : ''
  if (ctx.isStandalone) {
    const bits = [item ? `${count}× @item:${item}` : '', Number(gold) ? `${gold}g` : ''].filter(Boolean).join(', ')
    ctx.recordBeat(`**${mode === 'take' ? 'Removed' : 'Granted'}:** ${bits || 'items'}${note}`)
    return
  }
  const def: ComponentDef =
    mode === 'take'
      ? { type: 'action.takeItem', item, count, gold }
      : { type: 'action.giveItem', item, count, gold }
  await runStoryboardEffectDefs(ctx, node.title, [def], node.data.actorRef)
})

registerSideEffectNode('char_xp', async (node, ctx) => {
  const vars = ctx.getMergedFlags()
  const xp = Math.max(1, node.data.xp ?? 100)
  const reason = node.data.reason ? interpolateStoryVars(node.data.reason, vars) : ''
  if (ctx.isStandalone) {
    ctx.recordBeat(`**XP Awarded:** +${xp} XP${reason ? ` (${reason})` : ''}`)
    return
  }
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'action.awardXp', amount: String(xp), reason }], node.data.actorRef)
})

registerSideEffectNode('char_mortality', async (node, ctx) => {
  const action = node.data.mortalityAction ?? 'revive'
  const targets = resolveDynamicActorTargets(node.data.actorRef, {
    playerSheet: ctx.host.playerSheet,
    party: ctx.host.save?.party,
    flags: ctx.getMergedFlags(),
    seed: node.id
  })
  if (action === 'mark_dead' || action === 'mark_alive') {
    for (const raw of targets) {
      const npcId = raw.replace(/^@sheet:/, '').trim()
      if (!npcId) continue
      ctx.addEntityRef(`@sheet:${npcId}`)
      ctx.recordBeat(`**${action === 'mark_dead' ? 'Fallen' : 'Restored'}:** @sheet:${npcId}`)
      if (!ctx.isStandalone) {
        await engine('worlds.applyMutations', {
          world: ctx.effectiveWorld,
          mutations: [{ kind: 'set_npc_dead', npcId, dead: action === 'mark_dead' }]
        }).catch(failed('Could not update NPC mortality'))
      }
    }
    return
  }
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** ${action === 'kill' ? 'Slain' : 'Revived'}.`)
    return
  }
  await runStoryboardEffectDefs(
    ctx,
    node.title,
    [{ type: action === 'kill' ? 'action.kill' : 'action.revive' }],
    node.data.actorRef
  )
})

registerSideEffectNode('char_party', async (node, ctx) => {
  const action = node.data.partyAction ?? 'recruit'
  const targets = resolveDynamicActorTargets(node.data.actorRef, {
    playerSheet: ctx.host.playerSheet,
    party: ctx.host.save?.party,
    flags: ctx.getMergedFlags(),
    seed: node.id
  })
  for (const raw of targets) {
    const sheet = raw.replace(/^@sheet:/, '').trim()
    if (!sheet) continue
    ctx.addEntityRef(`@sheet:${sheet}`)
    ctx.recordBeat(`**Party:** ${action === 'recruit' ? 'Recruited' : 'Dismissed'} @sheet:${sheet}`)
    if (!ctx.isStandalone) {
      await runStoryboardEffectDefs(
        ctx,
        node.title,
        [{ type: 'world.recruit', sheet, mode: action }],
        sheet
      )
    }
  }
})

registerStoryNode({
  kind: 'char_save_roll',
  execute: async (node, ctx, step) => {
    const vars = ctx.getMergedFlags()
    const checkId = node.data.checkId?.trim() || 'dexterity'
    const dc = node.data.dc ?? 13
    const targets = resolveDynamicActorTargets(node.data.actorRef || '@player', {
      playerSheet: ctx.host.playerSheet,
      party: ctx.host.save?.party,
      flags: vars,
      seed: node.id
    })
    const actorSheet = (targets[0] ?? ctx.host.playerSheet ?? '').replace(/^@sheet:/, '').trim()
    if (actorSheet) ctx.addEntityRef(`@sheet:${actorSheet}`)
    const res = await engine('storyboards.rollCheck', {
      world: ctx.effectiveWorld,
      actorSheet,
      checkId,
      dc
    }).catch(() => ({ passed: Math.random() >= 0.5, total: 10, roll: 10, bonus: 0, label: checkId, dc }))
    const note = res.passed
      ? node.data.passNote ? interpolateStoryVars(node.data.passNote, vars) : ''
      : node.data.failNote ? interpolateStoryVars(node.data.failNote, vars) : ''
    ctx.recordBeat(
      `**Saving Throw (${res.label} DC ${res.dc}):** ${formatActorRefLink(actorSheet)} rolled ${res.total} — **${res.passed ? 'Saved' : 'Failed'}**${note ? ` · ${note}` : ''}`
    )
    step.advance(res.passed ? 'pass' : 'fail', res.passed ? 'pass' : 'fail')
  }
})

registerSideEffectNode('trigger_loot', async (node, ctx) => {
  const table = node.data.lootTableId?.trim()
  if (!table) return
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** Rolls loot table "${table}".`)
    return
  }
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'world.rollLoot', table }], node.data.actorRef)
})

registerSideEffectNode('trigger_combat', async (node, ctx) => {
  const creature = node.data.monsterId?.trim() || ''
  if (creature) ctx.addEntityRef(`@monster:${creature}`)
  if (ctx.isStandalone) {
    ctx.recordBeat(`**${node.title}:** Combat begins${creature ? ` against @monster:${creature}` : ''}.`)
    return
  }
  await runStoryboardEffectDefs(ctx, node.title, [{ type: 'world.startCombat', creature }])
})

registerSideEffectNode('run_pieces', async (node, ctx) => {
  await runStoryboardEffectDefs(ctx, node.title, node.data.pieces ?? [], node.data.actorRef)
})

registerSideEffectNode('do_verb', async (node, ctx) => {
  const { mapId, objectId, verb } = node.data
  if (ctx.isStandalone || !objectId || !verb) return
  await playViewEvents([{ kind: 'do_verb', data: { map: mapId, id: objectId, verb } }], node.title, ctx.effectiveWorld)
})
