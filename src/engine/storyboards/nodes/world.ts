import { controlSpawnerPiece } from '@shared/game/storyboards/nodes/defs/ControlSpawnerNode'
import { placedKey } from '@shared/effects'
import type { WorldMutation } from '@shared/game/mutations'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { layerOfAny } from '@shared/maps'
import { noteFailure } from '../../util/report'
import { spawnBlueprint } from '../../worlds/blueprints'
import { crossAsAsked } from '../../worlds/crossing/request'
import { advanceWorldTime, longRest, shortRest } from '../../worlds/time'
import type { RunContext } from '../context'
import { registerRunNode } from '../registry'

const STANCES = new Set(['allied', 'friendly', 'neutral', 'unfriendly', 'hostile'])
type Stance = 'allied' | 'friendly' | 'neutral' | 'unfriendly' | 'hostile'
const MAX_SPAWN = 12

const sheetOf = (raw: string): string => raw.replace(/^@sheet:/, '').trim()

/** The map a node names, or the first map the save has anyone standing on. */
function mapOf(rt: RunContext, mapId?: string): string {
  return mapId?.trim() || Object.keys(rt.save()?.stand ?? {})[0] || ''
}

function toast(rt: RunContext, title: string, lines: string[], tone = 'info'): void {
  if (lines.length) rt.cue('toast', { tone, title, text: lines.slice(0, 2).join(' · ') })
}

registerRunNode('world_mutation', {
  effect(node, rt) {
    const mutations = node.data.mutations ?? []
    if (rt.isStandalone) {
      for (const m of mutations) if ('flag' in m) rt.setFlag(m.flag, 'value' in m ? (m.value ?? true) : null)
      return
    }
    toast(rt, node.title, rt.applyMutations(mutations))
  }
})

registerRunNode('update_place', {
  effect(node, rt) {
    const vars = rt.flags()
    const placeKey = node.data.placeKey?.trim()
    if (!placeKey) return
    rt.addRef(`@place:${placeKey}`)
    const now = node.data.placeNow ? interpolateStoryVars(node.data.placeNow, vars) : undefined
    const looks = node.data.placeLooks ? interpolateStoryVars(node.data.placeLooks, vars) : undefined
    rt.recordBeat(`**Place Updated:** @place:${placeKey}${now ? ` — ${now}` : ''}`)
    rt.applyMutations([{ kind: 'update_place', placeKey, ...(now !== undefined ? { now } : {}), ...(looks !== undefined ? { looks } : {}) }])
  }
})

registerRunNode('update_region', {
  effect(node, rt) {
    const regionKey = node.data.regionKey?.trim()
    if (!regionKey) return
    rt.addRef(`@region:${regionKey}`)
    const summary = node.data.regionSummary ? interpolateStoryVars(node.data.regionSummary, rt.flags()) : undefined
    rt.recordBeat(`**Region Updated:** @region:${regionKey}${summary ? ` — ${summary}` : ''}`)
    rt.applyMutations([{ kind: 'update_region', regionKey, ...(summary !== undefined ? { summary } : {}) }])
  }
})

registerRunNode('set_object_flag', {
  effect(node, rt) {
    const mapId = mapOf(rt, node.data.mapId)
    const objectId = node.data.objectId?.trim()
    const flag = node.data.flag?.trim()
    if (!objectId || !flag) return
    const raw = interpolateStoryVars(node.data.varValue ?? 'true', rt.flags()).trim()
    const value: string | number | boolean = raw === 'true' ? true : raw === 'false' ? false : raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw
    rt.recordBeat(`**Object Flag:** ${objectId}.${flag} = ${String(value)}`)
    if (mapId) rt.applyMutations([{ kind: 'set_object_flag', mapId, objectId, flag, value }])
  }
})

registerRunNode('toggle_map_layer', {
  effect(node, rt) {
    const mapId = mapOf(rt, node.data.mapId)
    const layerId = node.data.layerId?.trim()
    if (!layerId) return
    const visible = node.data.layerVisible !== false
    rt.recordBeat(`**Map Layer:** ${layerId} → ${visible ? 'shown' : 'hidden'}`)
    if (!mapId) return
    rt.applyMutations([
      { kind: 'toggle_map_layer', mapId, layerId, visible, ...(typeof node.data.layerCollision === 'string' ? { collision: node.data.layerCollision } : {}) }
    ])
  }
})

registerRunNode('log_almanac', {
  effect(node, rt) {
    const text = interpolateStoryVars(node.data.text || '', rt.flags()).trim()
    if (!text) return
    rt.recordBeat(`**Almanac:** ${text}`)
    rt.post(node.title || 'Almanac', text)
  }
})

registerRunNode('fire_event', {
  effect(node, rt) {
    const eventId = node.data.eventId?.trim()
    if (!eventId) return
    rt.recordBeat(`**World Event Activated:** ${eventId}`)
    rt.applyMutations([{ kind: 'activate_event', eventId }])
  }
})

registerRunNode('emit_event', {
  effect(node, rt) {
    const vars = rt.flags()
    const name = interpolateStoryVars(node.data.emitEventName || '', vars).trim()
    if (!name) return
    const payload = node.data.emitEventPayload ? interpolateStoryVars(node.data.emitEventPayload, vars) : ''
    rt.recordBeat(`**Signal Emitted:** ${name}${payload ? ` (${payload})` : ''}`)
    if (!rt.isStandalone) rt.runEffectDefs(node.title, [{ type: 'world.emitEvent', event: name, payload }])
  }
})

registerRunNode('control_spawner', {
  effect(node, rt) {
    const spawner = node.data.spawnerId?.trim()
    if (!spawner) return
    const action = node.data.spawnerAction ?? 'trigger'
    rt.recordBeat(`**Spawner (${action}):** ${spawner}`)
    if (rt.isStandalone) return
    rt.runEffectDefs(
      node.title,
      [controlSpawnerPiece(node.data)]
    )
  }
})

registerRunNode('faction_authority', {
  effect(node, rt) {
    const vars = rt.flags()
    const factionId = node.data.factionId?.trim()
    if (!factionId) return
    rt.addRef(`@faction:${factionId}`)
    const action = node.data.authorityAction ?? 'grant'
    const actor = sheetOf(rt.targets(node.data.actorRef || '@player', node.id)[0] ?? rt.playerSheet() ?? '')
    if (actor) rt.addRef(`@sheet:${actor}`)
    const title = interpolateStoryVars(node.data.authorityTitle ?? '', vars)
    const rank = node.data.authorityRank?.trim() ?? ''
    if (action === 'grant' && !rank) {
      noteFailure(new Error('No rank set.'), 'storyboard', `"${node.title}" grants authority without a rank`)
      return
    }
    const who = actor ? `@sheet:${actor}` : 'Actor'
    rt.recordBeat(
      action === 'grant'
        ? `**Authority Granted:** ${who} named ${title} (${rank}) in @faction:${factionId}`
        : `**Authority Revoked:** ${who} in @faction:${factionId}`
    )
    const mutation: WorldMutation =
      action === 'grant'
        ? { kind: 'grant_faction_authority', factionId, title, rank, ...(actor ? { actorSheet: actor } : {}) }
        : { kind: 'revoke_faction_authority', factionId, ...(actor ? { actorSheet: actor } : {}) }
    rt.applyMutations([mutation], actor || null)
  }
})

registerRunNode('move_actor', {
  effect(node, rt) {
    const placeKey = node.data.placeKey?.trim()
    if (!placeKey) return
    rt.addRef(`@place:${placeKey}`)
    for (const raw of rt.targets(node.data.actorRef, node.id)) {
      const actor = sheetOf(raw)
      if (actor) rt.addRef(`@sheet:${actor}`)
      if (rt.isStandalone) {
        rt.recordBeat(`**Moved:** ${actor ? `@sheet:${actor}` : 'Actor'} → @place:${placeKey}`)
        continue
      }
      rt.applyMutations([{ kind: 'move_npc', npcId: actor, placeKey, ...(node.data.mapId ? { mapId: node.data.mapId } : {}) }])
    }
  }
})

registerRunNode('travel_map', {
  effect(node, rt) {
    const targetWorldId = node.data.targetWorldId?.trim()
    const placeKey = node.data.placeKey?.trim()
    const mapId = node.data.mapId?.trim()
    if (placeKey) rt.addRef(`@place:${placeKey}`)
    if (targetWorldId) rt.addRef(`@world:${targetWorldId}`)
    if (rt.isStandalone) return
    if (targetWorldId && targetWorldId !== rt.world) {
      rt.runEffectDefs(node.title, [{ type: 'world.changeWorld', world: targetWorldId, map: mapId || '' }])
      return
    }
    if (!placeKey && !mapId) return
    const minutes = node.data.travelMinutes
    try {
      crossAsAsked({
        world: rt.world,
        to: placeKey ? { type: 'place', place: placeKey } : { type: 'map', map: mapId },
        by: node.title,
        ...(minutes === undefined ? {} : { seconds: minutes * 60 })
      }, { show: true })
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not travel for "${node.title}"`)
    }
  }
})

registerRunNode('advance_clock', {
  effect(node, rt) {
    const save = rt.save()
    if (rt.isStandalone || !save) return
    const player = rt.playerSheet()
    const sheets = save.party?.length ? save.party : player ? [player] : []
    try {
      if (node.data.restKind === 'short') shortRest(save.id, sheets, {})
      else if (node.data.restKind === 'long') longRest(save.id, sheets)
      else advanceWorldTime(save.id, Math.max(1, node.data.clockAdvanceMinutes ?? 60) * 60, node.title, sheets)
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not advance time for "${node.title}"`)
    }
  }
})

registerRunNode('grant_reward', {
  effect(node, rt) {
    const vars = rt.flags()
    const d = node.data
    const itemId = d.itemId?.trim()
    const gold = d.gold ?? 0
    const xp = d.xp ?? 0
    const reason = d.reason ? interpolateStoryVars(d.reason, vars) : ''
    if (itemId) rt.addRef(`@item:${itemId}`)
    const mutations: WorldMutation[] = [
      ...(itemId || gold !== 0 ? [{ kind: 'grant_item' as const, itemId: itemId || '', ...(d.quantity ? { quantity: d.quantity } : {}), ...(gold !== 0 ? { gold } : {}) }] : []),
      ...(xp > 0 ? [{ kind: 'award_xp' as const, amount: xp, ...(reason ? { reason } : {}) }] : [])
    ]
    const summary = [itemId ? `${d.quantity ?? 1}× @item:${itemId}` : '', gold ? `${gold}g` : '', xp ? `${xp} XP` : ''].filter(Boolean).join(', ')
    if (summary) rt.recordBeat(`**Reward:** ${summary}${reason ? ` (${reason})` : ''}`)
    if (!rt.isStandalone && mutations.length) {
      const target = sheetOf(rt.targets(d.actorRef || '@player', node.id)[0] ?? rt.playerSheet() ?? '')
      toast(rt, node.title, rt.applyMutations(mutations, target || null), 'success')
    }
    if (d.buffId?.trim()) rt.runEffectDefs(node.title, [{ type: 'action.applyBuff', buff: d.buffId.trim() }], d.actorRef)
  }
})

registerRunNode('faction_shift', {
  effect(node, rt) {
    const factionId = node.data.factionId?.trim()
    if (factionId) rt.addRef(`@faction:${factionId}`)
    const message = node.data.boardMessage ? interpolateStoryVars(node.data.boardMessage, rt.flags()).trim() : ''
    if (message) rt.recordBeat(`**Faction Shift (@faction:${factionId || 'world'}):** ${message}`)
    if (rt.isStandalone) return
    if (factionId) {
      const stance = node.data.stance && STANCES.has(node.data.stance) ? (node.data.stance as Stance) : undefined
      rt.applyMutations([
        { kind: 'shift_faction', factionId, ...(node.data.powerDelta !== undefined ? { powerDelta: node.data.powerDelta } : {}), ...(stance ? { stance } : {}) }
      ])
    }
    if (message) rt.post(node.title, message)
  }
})

registerRunNode('spawn_entity', {
  effect(node, rt) {
    const monsterId = node.data.monsterId?.trim()
    if (monsterId) rt.addRef(`@monster:${monsterId}`)
    if (rt.isStandalone || !monsterId) return
    const map = mapOf(rt, node.data.mapId)
    if (!map) return
    const count = Math.max(1, Math.min(MAX_SPAWN, node.data.count ?? 1))
    const x = node.data.targetX ?? 320
    const y = node.data.targetY ?? 320
    const save = rt.save()
    const layer = node.data.targetLayer?.trim() || (save ? layerOfAny(save.stand, map, save.party ?? []) : null)
    if (!layer) {
      noteFailure(new Error(`Pick the map layer of ${map} to spawn into.`), 'storyboard', `Could not spawn "${monsterId}"`)
      return
    }
    for (let i = 0; i < count; i += 1) {
      try {
        spawnBlueprint(rt.world, map, monsterId, `${monsterId}_${Date.now()}_${i}`, node.title || monsterId, node.data.factionId?.trim() || 'hostile', { layer, at: { x: x + i * 36, y } })
      } catch (err) {
        noteFailure(err, 'storyboard', `Could not spawn "${monsterId}"`)
      }
    }
    rt.cue('toast', { tone: 'info', title: 'Spawned', text: `${count}× ${monsterId}` })
  }
})

registerRunNode('trigger_loot', {
  effect(node, rt) {
    const table = node.data.lootTableId?.trim()
    if (!table) return
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** Rolls loot table "${table}".`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: 'world.rollLoot', table }], node.data.actorRef)
  }
})

registerRunNode('trigger_combat', {
  effect(node, rt) {
    const creature = node.data.monsterId?.trim() || ''
    if (creature) rt.addRef(`@monster:${creature}`)
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** Combat begins${creature ? ` against @monster:${creature}` : ''}.`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: 'world.startCombat', creature }])
  }
})

registerRunNode('run_pieces', {
  effect(node, rt) {
    rt.runEffectDefs(node.title, node.data.pieces ?? [], node.data.actorRef, true)
  }
})

registerRunNode('do_verb', {
  effect(node, rt) {
    const { mapId, objectId, verb } = node.data
    if (rt.isStandalone || !objectId || !verb) return
    const path = rt.run.caller.linkPath ?? []
    const key = mapId && placedKey({ map: mapId, id: objectId })
    if (key && path.includes(key)) {
      rt.recordBeat('Stopped a wire loop at ' + node.title)
      return
    }
    const data = { map: mapId, id: objectId, verb, actorSheet: rt.playerSheet(), path: key ? [...path, key] : path }
    rt.cue('view', { events: [{ kind: 'do_verb', data }], title: node.title, world: rt.world })
  }
})
