import { routeOnHeld } from '@shared/game/nav'
import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { planTravel } from '@shared/game/components'
import { partyMembers, type GameSave } from '@shared/game/save'
import { mapBounds, mapObjects, objectSpot, standOn } from '@shared/maps'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { PLAY_WORK_AREA } from '@shared/game/playWork'
import { engineWork } from '../util/work'
import { boundsHold, type Point } from '@shared/shapes'
import { PLACE_TYPE_KEY } from '@shared/world'
import { gameCatalog } from '../../modules/game/characters'
import { characterBody } from './forms/body'
import { formation } from './interiors'
import { visitOf, whereIs } from '@shared/game/crossing'
import { activeMap } from './activeMap'
import { navigatePlace, type NavigatePlaceResult } from './placeNav'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'
import { advanceWorldTime } from './time'
import { resolveActorZoneStack } from './zoneTick'

/** Who leads the party in play; null when there is no one. */
const leaderOf = (world: string, save: GameSave): string | null => worlds.meta(world).player || partyMembers(save)[0] || null

/** Who leads the party in play, and the party. */
function partyOf(world: string, save: GameSave): { leader: string; party: string[] } {
  const leader = leaderOf(world, save)
  if (!leader) throw new WorldError('There is no party in play.')
  return { leader, party: partyMembers(save) }
}

/** The map the party is on: wherever the leader stands; null when none. */
const standingMap = (save: GameSave, leader: string): string | null => whereIs(save, leader)?.map ?? null

function partyMap(save: GameSave, leader: string): string {
  const map = standingMap(save, leader)
  if (!map) throw new WorldError('The party is not on a map.')
  return map
}

/** The map the party in play is on; null when no save is in play or the party stands on no map. */
export function findPartyMap(world: string): string | null {
  const save = saveInPlay(world, false)
  const leader = save ? leaderOf(world, save) : null
  return save && leader ? standingMap(save, leader) : null
}

export interface PartyWalk {
  map: string
  layer: string
  at: Point
  seconds: number
}

/**
 * Walks the party in play to a spot on the map they are on, by the way the leader can go; the time it takes passes.
 * Throws when no route reaches it: nobody moves.
 */
export function walkParty(world: string, to: Point): PartyWalk {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const { leader, party } = partyOf(world, save)
  const map = partyMap(save, leader)
  const outline = worlds.mapOutlineList(world).find((o) => o.use.map === map)
  if (!outline) throw new WorldError('The map the party is on is not in ' + world + '.')
  const standing = save.stand[map]?.[leader]
  if (!standing) throw new WorldError('The party leader is not standing on ' + outline.use.instance.name + '.')
  // The walk stays in the map layer the leader is in.
  const { layer, at: from } = standing
  if (!boundsHold(mapBounds(mapSpace(outline.use.instance, layer)), to)) throw new WorldError('That spot is outside ' + outline.use.instance.name + '.')
  const places = worlds.entities(world, PLACE_TYPE_KEY, false)
  const active = activeMap(world, save, outline, places)
  // Reported as Play work on the map; a failure is thrown on to whoever walks them, which routes it.
  const path = engineWork.runNow(
    { label: 'Finding the way', area: PLAY_WORK_AREA, unit: 'chunks', subject: outline.use.instance.id },
    (work) => routeOnHeld(active, gameCatalog(), save.thingFlags, characterBody(save, leader, gameCatalog()) ?? undefined, layer, from, to, work),
    true
  )
  if (!path) throw new WorldError('No route reaches that spot on ' + outline.use.instance.name + '.')
  const movers = party.flatMap((id) => characterBody(save, id, gameCatalog()) ?? [])
  let seconds = 0
  let at = from
  for (const step of path) {
    const terrain = resolveActorZoneStack(save, leader, { map, layer, at: step })?.terrain ?? null
    const leg = planTravel(movers, Math.hypot(step.x - at.x, step.y - at.y), terrain, save.flags)
    if (typeof leg === 'string') throw new WorldError(leg)
    seconds += leg.seconds
    at = step
  }
  const end = path.at(-1) ?? from
  saves.change(save.id, (s) => ({ ...s, stand: party.reduce((stand, id, i) => standOn(stand, id, map, { layer, at: formation(mapSpace(active.outline, layer), end, i) }), s.stand) }))
  if (seconds > 0) advanceWorldTime(save.id, seconds, 'walk', party)
  return { map, layer, at: end, seconds }
}

/**
 * Takes the party in play into a place by one of its doors: they walk to the door's approach, then go in. Throws when
 * no route reaches the door.
 */
export function enterByDoor(world: string, place: string, doorId?: string): NavigatePlaceResult {
  const use = worlds.mapOutlineList(world).map((o) => o.use).find((u) => u.entrances?.[place])
  const entry = use?.entrances?.[place]
  if (!use || !entry) throw new WorldError('This Place has no entrance on any map.')
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const { leader } = partyOf(world, save)
  if (partyMap(save, leader) !== use.map) throw new WorldError('This Place cannot be entered from here.')
  const door = doorId ? entry.doors.find((d) => d.id === doorId) : entry.doors[0]
  if (!door) throw new WorldError('This Place has no such entrance.')
  const object = mapObjects(use.instance.layers).find((o) => o.id === entry.object && o.visible)
  if (!object) throw new WorldError('This entrance is unavailable.')
  const spot = objectSpot(use.instance, object)
  if (save.stand[use.map]?.[leader]?.layer !== spot.layer) throw new WorldError('This Place cannot be entered from here.')
  const approach = interactionPoint(spot.at, [door.approach], door.id)
  walkParty(world, approach)
  return navigatePlace({ world, placeKey: place, doorId: door.id }, { show: true })
}

/** Takes the party in play back out of the place they are visiting, the way they came in. */
export function leavePlace(world: string): NavigatePlaceResult {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const visit = visitOf(save, leaderOf(world, save))
  if (!visit) throw new WorldError('The party is not inside a place.')
  return navigatePlace({ world, placeKey: visit.place, leave: true }, { show: true })
}
