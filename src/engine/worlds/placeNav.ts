import { moveThroughDoor, planPassage } from './placeDoors'
import { resolvePlaceNav } from '@shared/game/zones'
import { PLACE_TYPE_KEY, worldLink } from '@shared/world'
import { placeSpot } from '@shared/maps'
import { ToolError } from '../tools/types'
import { planTravel, transitDistance } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { gameCatalog } from '../../modules/game/characters'
import { locateBody } from './forms/body'
import { actorScope } from './scope'
import { resolveActorZoneStack } from './zoneTick'
import { travelParty } from './party'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { recordWorldBeat } from './worldPulse'
import { wakeMapSpawners } from './spawners'
import { WorldError, worlds } from './store'
import { advanceWorldTime } from './time'

export interface NavigatePlaceRequest {
  world: string
  placeKey: string
  doorId?: string
  leave?: boolean
  travelMinutes?: number
}

export interface NavigatePlaceResult {
  mode: 'map' | 'scene'
  placeKey: string
  placeName: string
  mapId: string | null
  travelMinutes: number
  message: string | null
}

/**
 * Navigates the active party into a Place:
 * - Honors `place.map_portal` (transitions the party onto another playable map at `spawnPlaceKey` or `(spawnX, spawnY)`).
 * - Otherwise positions the party at the destination Place for the full-viewport Illustrated Place Scene Stage.
 * - Advances `WorldClock` cleanly whenever `travelMinutes > 0` (triggering `zone.aura` ticks and corpse decay sweeps),
 *   while instant room-to-room transitions (`travelMinutes === 0`) pass zero time.
 */
export function navigatePlace(req: NavigatePlaceRequest): NavigatePlaceResult {
  const { world, placeKey } = req
  if (!worlds.exists(world)) throw new WorldError(`There is no world "${world}".`)
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')

  const places = worlds.entities(world, PLACE_TYPE_KEY, false)
  const targetRec = places[placeKey]
  if (!targetRec) throw new ToolError(`Place "${placeKey}" not found in "${world}".`)

  const nav = resolvePlaceNav(placeKey, places, save.flags)
  const placeName = String(targetRec.Name || placeKey)

  if (!req.leave && nav.portal?.requiredFlag && !save.flags[nav.portal.requiredFlag]) {
    throw new ToolError(nav.portal.lockedMessage || 'The way ahead is sealed.')
  }

  const authoredMinutes = Math.max(
    0,
    req.leave ? 0 : Math.round(req.travelMinutes ?? nav.portal?.travelMinutes ?? nav.scene?.travelMinutes ?? 0)
  )
  const partySheets = save.party?.length ? save.party : Object.keys(save.characters)

  const uses = worlds.mapUses(world)
  const bound = uses.find(u => u.entrances?.[placeKey])
  const passage = bound || req.doorId || req.leave
    ? planPassage(save, placeKey, req.doorId, !!req.leave, uses, places, worlds.meta(world).player || partySheets[0])
    : null
  const targetPt = bound ? placeSpot(bound, placeKey, req.doorId) : null
  const catalog = gameCatalog()
  const movers = partySheets.flatMap(id => {
    const record = save.characters[id]?.game
    const body = record ? GameEntity.fromRecord(record, catalog) : locateBody(save, id, catalog)?.body
    if (!(body instanceof GameEntity)) return []
    body.scope = actorScope(save, id)
    return [body]
  })
  const terrain = resolveActorZoneStack(save, partySheets[0] ?? '', { map: bound?.map, at: targetPt ?? undefined, placeKey })?.terrain ?? null
  const plan = planTravel(movers, transitDistance(authoredMinutes * 60), terrain, save.flags)
  if (typeof plan === 'string') throw new WorldError(plan)
  const travelMinutes = Math.round(plan.seconds / 60)
  if (plan.seconds > 0) advanceWorldTime(save.id, plan.seconds, 'travel:' + placeKey, partySheets)

  if (passage) {
    moveThroughDoor(save.id, partySheets, passage)
    wakeMapSpawners(world, passage.map, true)
    return {
      mode: 'map', placeKey: passage.visit?.place ?? '', placeName, mapId: passage.map, travelMinutes,
      message: req.leave ? 'Left ' + placeName + '.' : 'Entered ' + placeName + '.'
    }
  }

  // Mode A: Map Transition (`place.map_portal`)
  if (nav.portal?.targetMapId) {
    const targetMapId = nav.portal.targetMapId
    const targetMap = uses.find(u => u.map === targetMapId)?.instance
    if (!targetMap) throw new ToolError(`Destination map "${targetMapId}" does not exist.`)

    const destPlace = nav.portal.spawnPlaceKey || ''
    if (destPlace) {
      travelParty(save.id, targetMapId, destPlace)
    } else if (nav.portal.spawnX >= 0 && nav.portal.spawnY >= 0) {
      const pt = { x: Math.round(nav.portal.spawnX), y: Math.round(nav.portal.spawnY) }
      saves.change(save.id, (s) => {
        const nextMapStand = { ...(s.stand[targetMapId] ?? {}) }
        for (const actorId of partySheets) {
          nextMapStand[actorId] = { at: pt }
        }
        return {
          ...s,
          stand: { ...s.stand, [targetMapId]: nextMapStand }
        }
      })
    } else {
      travelParty(save.id, targetMapId, '')
    }

    wakeMapSpawners(world, targetMapId, true)
    const arrivedPlace = destPlace || placeKey
    const msg = travelMinutes > 0 ? `Travelled to ${placeName} (${travelMinutes} min).` : `Entered ${placeName}.`
    const leadActor = partySheets[0]
    recordWorldBeat(save.id, {
      placeKey: arrivedPlace,
      mapId: targetMapId,
      category: 'travel',
      actor: leadActor
        ? { kind: 'sheet', id: leadActor, name: leadActor }
        : { kind: 'world', id: 'party', name: 'Party' },
      origin: { kind: 'user', ...(leadActor ? { asSheet: leadActor } : {}) },
      summary: msg,
      details: { mode: 'map', placeKey: arrivedPlace, placeName, mapId: targetMapId, travelMinutes, party: partySheets }
    })
    return {
      mode: 'map',
      placeKey: arrivedPlace,
      placeName,
      mapId: targetMapId,
      travelMinutes,
      message: msg
    }
  }

  // Mode B: Illustrated Place Scene Stage
  const whereLink = worldLink(world, PLACE_TYPE_KEY, placeKey)

  saves.change(save.id, (s) => {
    const nextChars = { ...s.characters }
    for (const actorId of partySheets) {
      const prev = nextChars[actorId]
      nextChars[actorId] = { game: prev?.game ?? null, where: whereLink }
    }
    return { ...s, characters: nextChars }
  })

  const leadActor = partySheets[0]
  const arriveMsg = travelMinutes > 0 ? `Arrived at ${placeName} (${travelMinutes} min).` : `Arrived at ${placeName}.`
  recordWorldBeat(save.id, {
    placeKey,
    category: 'travel',
    actor: leadActor
      ? { kind: 'sheet', id: leadActor, name: leadActor }
      : { kind: 'world', id: 'party', name: 'Party' },
    origin: { kind: 'user', ...(leadActor ? { asSheet: leadActor } : {}) },
    summary: arriveMsg,
    details: { mode: 'scene', placeKey, placeName, travelMinutes, party: partySheets }
  })

  return {
    mode: 'scene',
    placeKey,
    placeName,
    mapId: null,
    travelMinutes,
    message: travelMinutes > 0 ? `Arrived at ${placeName} (${travelMinutes} min).` : null
  }
}
