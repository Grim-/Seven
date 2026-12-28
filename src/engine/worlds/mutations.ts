import { mapStateKey } from '@shared/game/interior'
import { placedKey } from '@shared/effects'
import { FactionAuthority, Inventory, Item } from '@shared/game/components'
import { partyMembers } from '@shared/game/save'
import { createComponent, GameEntity } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { describeMutation, type WorldMutation } from '@shared/game/mutations'
import { factionRank } from '@shared/game/factions'
import type { WorldBeatOrigin } from '@shared/game/worldPulse'
import { encodeZoneComponents } from '@shared/game/zones'
import { visitOf } from '@shared/game/crossing'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, type WorldEntity } from '@shared/world'
import { splitNpcRef } from '@shared/worldNpcs'
import { crossTo } from './crossing'
import { awardCharacterXp, gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { noteFailure } from '../util/report'
import { factions } from '../factions/store'
import { worldEvents } from './events'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'
import { recordWorldBeat } from './worldPulse'

export interface MutationRunResult {
  applied: number
  log: string[]
}

/**
 * Executes a declarative `WorldMutation[]` batch atomically against the active world save.
 * Used by Storyboards, *Pathfinder: WOTR* Story Scroll choices, Meta-Event outcomes,
 * Command Table decrees, Zone Puzzles, and DM tools.
 */
export function applyWorldMutations(
  worldId: string,
  mutations: readonly WorldMutation[],
  opts: { actorSheet?: string | null; origin?: WorldBeatOrigin; placeKey?: string | null } = {}
): MutationRunResult {
  if (!worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
  const save = saveInPlay(worldId, true)
  if (!save) throw new WorldError('No active save in play.')
  if (!mutations.length) return { applied: 0, log: [] }

  const log: string[] = []
  let applied = 0
  let npcsDirty = false
  const party = partyMembers(save)
  const targetActor = opts.actorSheet || party[0] || worlds.meta(worldId).player || null

  for (const m of mutations) {
    try {
      if (m.kind === 'set_flag') {
        saves.change(save.id, (s) => ({ ...s, flags: { ...s.flags, [m.flag]: m.value } }))
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'clear_flag') {
        saves.change(save.id, (s) => {
          const { [m.flag]: _gone, ...rest } = s.flags
          return { ...s, flags: rest }
        })
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'move_npc') {
        crossTo(worldId, { who: [m.npcId], to: { type: 'place', place: m.placeKey, map: m.mapId ?? '' }, by: describeMutation(m) }, { save: save.id })
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'set_npc_dead') {
        const npcId = splitNpcRef(m.npcId)?.id ?? m.npcId
        saves.change(save.id, (s) => ({
          ...s,
          npcs: {
            ...s.npcs,
            [npcId]: {
              ...(s.npcs[npcId] ?? {}),
              dead: m.dead,
              ...(m.dead ? { diedAt: s.clock.time } : {}),
              updatedAt: Date.now()
            }
          }
        }))
        npcsDirty = true
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'set_object_flag') {
        const key = placedKey({ map: m.mapId, id: m.objectId })
        saves.change(save.id, (s) => ({
          ...s,
          thingFlags: {
            ...s.thingFlags,
            [key]: { ...(s.thingFlags[key] ?? {}), [m.flag]: m.value }
          }
        }))
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'toggle_map_layer') {
        saves.change(save.id, (s) => ({
          ...s,
          mapLayers: {
            ...(s.mapLayers ?? {}),
            [mapStateKey(s, m.mapId)]: {
              ...(s.mapLayers?.[mapStateKey(s, m.mapId)] ?? {}),
              [m.layerId]: { visible: m.visible, ...(m.collision !== undefined ? { collision: m.collision } : {}) }
            }
          }
        }))
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'update_place') {
        const patch: WorldEntity = {}
        if (m.now !== undefined) patch.Now = m.now
        if (m.looks !== undefined) patch.Looks = m.looks
        if (m.image !== undefined) patch.Image = m.image
        if (m.comps !== undefined) patch.Comps = encodeZoneComponents(m.comps)
        if (Object.keys(patch).length) {
          worlds.put(worldId, PLACE_TYPE_KEY, m.placeKey, patch)
          applied++
          log.push(describeMutation(m))
        }
        continue
      }

      if (m.kind === 'update_region') {
        const patch: WorldEntity = {}
        if (m.summary !== undefined) patch.Summary = m.summary
        if (m.comps !== undefined) patch.Comps = encodeZoneComponents(m.comps)
        if (Object.keys(patch).length) {
          worlds.put(worldId, REGION_TYPE_KEY, m.regionKey, patch)
          applied++
          log.push(describeMutation(m))
        }
        continue
      }

      if (m.kind === 'shift_faction') {
        const cur = factions.find(m.factionId, worldId, 'play')
        if (cur) {
          if (m.powerDelta && cur.power === undefined) noteFailure(new WorldError(`${cur.name} has no Power set.`), 'world', 'Could not change faction power')
          const nextPower = m.powerDelta && cur.power !== undefined ? Math.max(0, Math.min(100, cur.power + m.powerDelta)) : cur.power
          const nextRelations = { ...(cur.relations ?? {}) }
          if (m.targetFactionId && m.stance) nextRelations[m.targetFactionId] = m.stance
          saves.change(save.id, (s) => ({
            ...s,
            factions: {
              ...(s.factions ?? {}),
              [cur.id]: {
                ...(s.factions?.[cur.id] ?? {}),
                ...(nextPower !== undefined ? { power: nextPower } : {}),
                relations: nextRelations
              }
            }
          }))
          factions.emit('changed', worldId)
          applied++
          log.push(describeMutation(m))
        }
        continue
      }

      if (m.kind === 'grant_faction_authority') {
        const ladder = factions.find(m.factionId, worldId, 'play')
        if (!ladder || !factionRank(ladder, m.rank)) {
          noteFailure(new WorldError(m.rank ? `"${m.rank}" is not a rank of ${ladder?.name ?? m.factionId}.` : 'No rank set.'), 'world', 'Could not grant faction authority')
          continue
        }
        const who = m.actorSheet || targetActor
        if (who) {
          const resolved = findSheet(who, worldId) ?? who
          const s = getSheet(resolved)
          if (s.game) {
            const kept = s.game.comps.filter(
              (c) => !(c.type === FactionAuthority.type && String(c.params?.factionId || '') === m.factionId)
            )
            const made = createComponent({
              type: FactionAuthority.type,
              factionId: m.factionId,
              title: m.title,
              rank: m.rank,
              ...(m.powers?.length ? { powers: m.powers } : {})
            })
            if (made) {
              setGame(s.id, { ...s.game, comps: [...kept, made.toJSON()] })
              applied++
              log.push(describeMutation(m))
            }
          }
        }
        continue
      }

      if (m.kind === 'revoke_faction_authority') {
        const who = m.actorSheet || targetActor
        if (who) {
          const resolved = findSheet(who, worldId) ?? who
          const s = getSheet(resolved)
          if (s.game) {
            const nextComps = s.game.comps.filter(
              (c) => !(c.type === FactionAuthority.type && String(c.params?.factionId || '') === m.factionId)
            )
            setGame(s.id, { ...s.game, comps: nextComps })
            applied++
            log.push(describeMutation(m))
          }
        }
        continue
      }

      if (m.kind === 'set_atmosphere') {
        saves.change(save.id, (s) => {
          const prevEffects = s.atmosphere?.effects ?? []
          let nextEffects = prevEffects
          if (m.effectsMode === 'clear') {
            nextEffects = []
          } else if (m.effectsMode === 'replace') {
            nextEffects = m.effects ?? []
          } else if (m.effects?.length) {
            const byId = new Map(prevEffects.map((e) => [e.id, e]))
            for (const eff of m.effects) byId.set(eff.id, eff)
            nextEffects = [...byId.values()]
          }
          return {
            ...s,
            atmosphere: {
              weather: m.weather || 'clear',
              ...(m.moodPreset ? { moodPreset: m.moodPreset } : {}),
              ...(m.moodStrength !== undefined ? { moodStrength: m.moodStrength } : {}),
              ...(m.ambientTrack ? { ambientTrack: m.ambientTrack } : {}),
              ...(nextEffects.length ? { effects: nextEffects } : {}),
              ...(m.note ? { note: m.note } : {}),
              updatedAt: s.clock.time
            }
          }
        })
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'grant_item' && targetActor) {
        const resolved = findSheet(targetActor, worldId) ?? targetActor
        const s = getSheet(resolved)
        if (s.game) {
          const cat = gameCatalog()
          const ent = GameEntity.fromRecord(s.game, cat)
          const bag = ent.comp(Inventory)
          if (bag) {
            if (m.gold) bag.changeGold(m.gold)
            if (m.itemId) {
              const tpl = cat.template(ITEM_TEMPLATES, m.itemId)
              if (tpl) {
                const made = createComponent({ ...tpl, type: 'item', id: m.itemId, quantity: m.quantity ?? 1 })
                if (made instanceof Item) bag.add(made)
              }
            }
            setGame(s.id, ent.toRecord())
            applied++
            log.push(describeMutation(m))
          }
        }
        continue
      }

      if (m.kind === 'award_xp' && targetActor) {
        awardCharacterXp(targetActor, { amount: m.amount, reason: m.reason || 'Story progress' })
        applied++
        log.push(describeMutation(m))
        continue
      }

      if (m.kind === 'activate_event') {
        worldEvents.setStatus(m.eventId, 'active', worldId)
        applied++
        log.push(describeMutation(m))
        continue
      }
    } catch (err) {
      noteFailure(err, 'worlds', `Could not apply mutation ${m.kind}`)
    }
  }

  if (npcsDirty) npcs.emit('changed', worldId)
  if (applied > 0) {
    const summary = log.length === 1 ? log[0] : `${log[0]} (+${log.length - 1} more)`
    recordWorldBeat(save.id, {
      placeKey: opts.placeKey ?? visitOf(saves.get(save.id), targetActor)?.place,
      category: mutations.some((m) => m.kind === 'set_flag' || m.kind === 'clear_flag') ? 'flag' : 'world_event',
      actor: targetActor
        ? { kind: 'sheet', id: targetActor, name: targetActor }
        : { kind: 'world', id: 'world', name: 'World' },
      origin: opts.origin ?? { kind: 'world_sim' },
      summary,
      details: { applied, log, mutations: [...mutations] }
    })
  }
  return { applied, log }
}
