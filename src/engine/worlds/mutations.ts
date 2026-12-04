import { placedKey } from '@shared/effects'
import { FactionAuthority, Inventory, Item } from '@shared/game/components'
import { createComponent, GameEntity } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { describeMutation, type WorldMutation } from '@shared/game/mutations'
import { encodeZoneComponents } from '@shared/game/zones'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, worldLink, type WorldEntity } from '@shared/world'
import { cleanStory } from '@shared/story'
import { npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { shapeBounds } from '@shared/shapes'
import { awardCharacterXp, gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { noteFailure } from '../util/report'
import { factions } from '../factions/store'
import { worldEvents } from './events'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'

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
  opts: { actorSheet?: string | null } = {}
): MutationRunResult {
  if (!worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
  const save = saveInPlay(worldId, true)
  if (!save) throw new WorldError('No active save in play.')
  if (!mutations.length) return { applied: 0, log: [] }

  const log: string[] = []
  let applied = 0
  let npcsDirty = false
  const party = save.party?.length ? save.party : Object.keys(save.characters)
  const targetActor = opts.actorSheet || party[0] || worlds.meta(worldId).player || null
  const uses = worlds.mapUses(worldId)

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
        const npcId = splitNpcRef(m.npcId)?.id ?? m.npcId
        const actorId = npcActorId(worldId, npcId)
        const whereLink = worldLink(worldId, PLACE_TYPE_KEY, m.placeKey)
        const targetUse =
          (m.mapId ? uses.find((u) => u.map === m.mapId) : null) ??
          uses.find((u) => Boolean(u.spawns?.[m.placeKey] || u.shapes[m.placeKey])) ??
          uses[0] ??
          null
        const pt = targetUse
          ? targetUse.spawns?.[m.placeKey] ??
            (targetUse.shapes[m.placeKey]
              ? (() => {
                  const b = shapeBounds(targetUse.shapes[m.placeKey])
                  return { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }
                })()
              : null)
          : null

        saves.change(save.id, (s) => {
          const prevNpc = s.npcs[npcId] ?? {}
          const nextStand = { ...s.stand }
          if (targetUse && pt) {
            for (const [mKey, entries] of Object.entries(nextStand)) {
              if (actorId in entries) {
                const { [actorId]: _old, ...kept } = entries
                nextStand[mKey] = kept
              }
            }
            nextStand[targetUse.map] = {
              ...(nextStand[targetUse.map] ?? {}),
              [actorId]: { at: pt, actions: '', decisions: '' }
            }
          }
          return {
            ...s,
            npcs: {
              ...s.npcs,
              [npcId]: {
                ...prevNpc,
                story: cleanStory({ ...(prevNpc.story ?? {}), where: whereLink }),
                updatedAt: Date.now()
              }
            },
            stand: nextStand
          }
        })
        npcsDirty = true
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
            [m.mapId]: {
              ...(s.mapLayers?.[m.mapId] ?? {}),
              [m.layerId]: { visible: m.visible, ...(m.solid !== undefined ? { solid: m.solid } : {}) }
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
          const basePower = cur.power ?? 50
          const nextPower = m.powerDelta ? Math.max(0, Math.min(100, basePower + m.powerDelta)) : basePower
          const nextRelations = { ...(cur.relations ?? {}) }
          if (m.targetFactionId && m.stance) nextRelations[m.targetFactionId] = m.stance
          saves.change(save.id, (s) => ({
            ...s,
            factions: {
              ...(s.factions ?? {}),
              [cur.id]: {
                ...(s.factions?.[cur.id] ?? {}),
                power: nextPower,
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
        saves.change(save.id, (s) => ({
          ...s,
          atmosphere: {
            weather: m.weather || 'clear',
            ...(m.moodPreset ? { moodPreset: m.moodPreset } : {}),
            ...(m.moodStrength !== undefined ? { moodStrength: m.moodStrength } : {}),
            ...(m.ambientTrack ? { ambientTrack: m.ambientTrack } : {}),
            ...(m.note ? { note: m.note } : {}),
            updatedAt: s.clock.time
          }
        }))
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
  return { applied, log }
}
