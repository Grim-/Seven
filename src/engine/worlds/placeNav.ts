import { visitOf, type Crossed, type DestinationRecord, type Held } from '@shared/game/crossing'
import type { PlacedRef, ViewEvent } from '@shared/effects'
import { parentOf, type PlaceDoor } from '@shared/game/geography'
import { partyMembers, type GameSave } from '@shared/game/save'
import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { createComponent } from '@shared/game/core'
import { mapObjects, mapUseInPlay, objectSpot, type WorldMapUse } from '@shared/maps'
import { PLACE_TYPE_KEY } from '@shared/world'
import { notFound } from '@shared/errors'
import { activeMap } from './activeMap'
import { crossTo, type CrossOptions } from './crossing'
import { saveInPlay } from './playLayer'
import { WorldError, worlds } from './store'

export interface NavigatePlaceRequest {
  world: string
  placeKey: string
  doorId?: string
  leave?: boolean
  travelMinutes?: number
  /** True when the player clicked directly on the entrance in Play View (no walk-up required). */
  direct?: boolean
}

export interface NavigatePlaceResult {
  /** `held`: something has them wait where they are; they go on by themselves once it lets them. */
  mode: 'map' | 'scene' | 'held'
  placeKey: string
  placeName: string
  mapId: string | null
  travelMinutes: number
  message: string | null
  /** What anything that heard of it has to show. */
  view: ViewEvent[]
}

/** The door of a place the party's leader stands at, ready to go in by. Throws when they can't from here. */
function doorTaken(world: string, save: GameSave, uses: WorldMapUse[], places: Record<string, Record<string, unknown>>, place: string, doorId: string | undefined, leader: string, direct = false): DestinationRecord {
  if (save.interior) throw new WorldError('Leave the current interior first.')
  const current = visitOf(save, leader)
  const source = uses.find((u) => u.entrances?.[place])
  if (!source || parentOf(places, place) !== (current?.place ?? null) || (current && current.map !== source.map)) throw new WorldError('This Place cannot be entered from here.')
  const entry = mapUseInPlay(source, save.flags).entrances?.[place]
  if (!entry || !entry.doors.length) throw new WorldError('Select an available entrance for this Place.')
  const outline = worlds.mapOutline(world, source.map)
  const shown = outline ? activeMap(world, save, outline, places).outline : source.instance
  const object = mapObjects(shown.layers).find((o) => o.id === entry.object && o.visible)
  if (!object) throw new WorldError('This entrance is unavailable.')
  const { layer, at } = objectSpot(shown, object)
  const standing = save.stand[source.map]?.[leader]
  const atDoor = (d: PlaceDoor) => {
    const approach = interactionPoint(at, [d.approach], d.id)
    return standing?.layer === layer && Math.abs(standing.at.x - approach.x) <= 1 && Math.abs(standing.at.y - approach.y) <= 1
  }
  const door = doorId
    ? entry.doors.find((d) => d.id === doorId)
    : (entry.doors.find(atDoor) ?? (entry.doors.length === 1 ? entry.doors[0] : undefined))
  if (!door) throw new WorldError('Select an available entrance for this Place.')
  if (!direct && !atDoor(door)) throw new WorldError('Move to ' + door.label + ' before entering.')
  return { type: 'door', place, door: door.id }
}

/** Resolves the bound entrance object (and any `world.passage` attached to it) for a Place without interior map doors. */
function boundSceneEntrance(
  world: string,
  save: GameSave,
  uses: WorldMapUse[],
  places: Record<string, Record<string, unknown>>,
  place: string
): { thing: PlacedRef; passage: PassagePiece | null } | undefined {
  const source = uses.find((u) => u.entrances?.[place])
  if (!source) return undefined
  const entry = mapUseInPlay(source, save.flags).entrances?.[place]
  if (!entry) throw new WorldError('This entrance is unavailable.')
  const outline = worlds.mapOutline(world, source.map)
  const shown = outline ? activeMap(world, save, outline, places).outline : source.instance
  const object = mapObjects(shown.layers).find((o) => o.id === entry.object && o.visible)
  if (!object) throw new WorldError('This entrance is unavailable.')
  const def = (object.comps ?? []).find((c) => c.type === PassagePiece.type)
  const comp = def ? createComponent(def) : null
  const passage = comp instanceof PassagePiece && comp.configured ? comp : null
  return { thing: { map: source.map, id: entry.object }, passage }
}

/** Takes the party in play into a place (by the door its leader stands at, when it has any, or into its scene), or back out of the one they are in. */
export function navigatePlace(req: NavigatePlaceRequest, options: Pick<CrossOptions, 'show'> = {}): NavigatePlaceResult {
  const { world, placeKey } = req
  if (!worlds.exists(world)) throw notFound(new WorldError(`There is no world "${world}".`))
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const places = worlds.entities(world, PLACE_TYPE_KEY, false)
  if (!places[placeKey]) throw notFound(new WorldError(`Place "${placeKey}" not found in "${world}".`))
  const placeName = String(places[placeKey].Name || placeKey)
  const party = partyMembers(save)
  const leader = worlds.meta(world).player || party[0] || ''
  const uses = worlds.outlineUses(world)

  let to: DestinationRecord = { type: 'place', place: placeKey }
  let thing: PlacedRef | undefined
  const hasLiveDoors = uses.some((u) => Boolean(mapUseInPlay(u, save.flags).entrances?.[placeKey]?.doors.length))
  if (req.leave) {
    if (save.interior || visitOf(save, leader)?.place !== placeKey) throw new WorldError('There is no return path from this Place.')
    to = { type: 'back' }
  } else if (req.doorId || hasLiveDoors) {
    to = doorTaken(world, save, uses, places, placeKey, req.doorId, leader, req.direct === true)
  } else {
    const bound = boundSceneEntrance(world, save, uses, places, placeKey)
    if (bound) {
      thing = bound.thing
      if (bound.passage) {
        const sealed = bound.passage.sealedFor(save.flags)
        if (sealed) throw new WorldError(sealed)
        const dest = bound.passage.destination({ use: (map) => worlds.outlineUse(world, map) }, bound.thing.map)
        if (dest) to = dest
      }
    }
  }
  const seconds = req.leave ? 0 : req.travelMinutes === undefined ? undefined : req.travelMinutes * 60
  const went = crossTo(world, { who: party, to, by: placeName, ...(thing ? { thing } : {}), ...(seconds === undefined ? {} : { seconds }) }, options)
  return placeResult(went, placeKey, placeName, req.leave === true)
}

function placeResult(went: Crossed | Held, placeKey: string, placeName: string, left: boolean): NavigatePlaceResult {
  if (went.state === 'held') return { mode: 'held', placeKey, placeName, mapId: null, travelMinutes: 0, message: null, view: [] }
  const travelMinutes = Math.round(went.seconds / 60)
  const time = travelMinutes > 0 ? ` (${travelMinutes} min)` : ''
  return {
    mode: went.map ? 'map' : 'scene',
    placeKey: went.place ?? '',
    placeName,
    mapId: went.map,
    travelMinutes,
    message: left ? `Left ${placeName}.` : went.map ? `Entered ${placeName}${time}.` : time ? `Arrived at ${placeName}${time}.` : null,
    view: went.outcome.view
  }
}
