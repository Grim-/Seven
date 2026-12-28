import { allBeings, aboard, onMap, putBeing } from '@shared/game/beings'
import { Vessel } from '@shared/game/components'
import { interactionDefs } from '@shared/game/components/InteractionPoint'
import { spawn, type GameEntity, type Template } from '@shared/game/core'
import type { MapPoint } from '@shared/game/core/params'
import { CHARACTER_TEMPLATES } from '@shared/game/templateKinds'
import { isBeingMapObject, mapBounds, mapObjects, objectSpot, type MapData, type MapSpace, type MapSpot, type ObjectLayerData } from '@shared/maps'
import { boundsHold } from '@shared/shapes'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { gameCatalog } from '../../modules/game/characters'
import { noteFailure } from '../util/report'
import { formation } from './interiors'
import type { GameSave } from '@shared/game/save'
import { saves } from './saves'
import { WorldError, worlds } from './store'

/** The map layer a point is in, once it is checked to lie inside it. */
export function validatePoint(world: string, point: MapPoint): MapSpace {
  const data = worlds.outlineUse(world, point.map)?.instance
  if (!data) throw new WorldError('Attach the selected map to this world first.')
  if (!mapSpaces(data).some((l) => l.id === point.layer)) throw new WorldError('The selected map layer is not on ' + data.name + '.')
  const space = mapSpace(data, point.layer)
  if (!boundsHold(mapBounds(space), point.at)) throw new WorldError('The selected position is outside the map layer.')
  return space
}

function registerBeingBody(
  save: GameSave,
  body: GameEntity,
  spot: MapPoint,
  image: string | null,
  crewOverrides: string[] | undefined,
  strictCrewLength: boolean
): GameSave {
  const catalog = gameCatalog()
  const vessel = body.comp(Vessel)
  const deck = vessel?.interior
  if (vessel && !deck) throw new WorldError('Choose a boarding spawn for this vehicle.')
  const roles = vessel?.crew ?? []
  if (strictCrewLength && roles.length !== (crewOverrides?.length ?? 0)) {
    throw new WorldError('The crew roster changed. Select the template again.')
  }
  const staff = roles.map((member, index) => {
    const chosen = crewOverrides?.[index] || member.member
    if (!chosen) throw new WorldError(`Assign a character template for crew role ${index + 1} on ${body.name}.`)
    member.params.member = chosen
    const def = catalog.entity(CHARACTER_TEMPLATES, chosen)
    if (!def) throw new WorldError('Missing template: ' + chosen)
    const person = spawn(def, catalog)
    member.actor = person.uid
    return { member, person }
  })
  let next = putBeing(save, {
    entity: body.toRecord(),
    presence: onMap(spot),
    image: image || String(vessel?.params.hullImage || '') || null
  })
  if (deck && vessel) {
    const data = validatePoint(save.world, deck)
    if (deck.map === spot.map) throw new WorldError('Choose an exterior map distinct from the interior.')
    if (staff.length >= vessel.capacity || staff.length < vessel.crewRequired) throw new WorldError('Check assigned crew, minimum crew and passenger capacity.')
    for (const [i, { member, person }] of staff.entries()) {
      const station = member.station
      if (station && (station.map !== deck.map || station.layer !== deck.layer)) throw new WorldError('Crew stations must be on the map layer of the deck.')
      if (station) validatePoint(save.world, station)
      const at = station?.at ?? formation(data, deck.at, vessel.capacity - 1 - i)
      next = putBeing(next, { entity: person.toRecord(), presence: aboard(body.uid, { layer: deck.layer, at }) })
    }
  }
  return next
}

export function placeBeingFromObject(save: GameSave, mapId: string, obj: ObjectLayerData, at: MapSpot): GameSave {
  const spot: MapPoint = { map: mapId, ...at }
  validatePoint(save.world, spot)
  const catalog = gameCatalog()
  const template: Template = {
    ref: { kind: 'map_object', id: obj.id },
    name: obj.name,
    image: obj.image,
    components: [...(obj.comps ?? []), ...interactionDefs(obj.interactionPoints)]
  }
  const body = spawn(template, catalog)
  return registerBeingBody(save, body, spot, obj.image || null, obj.crew, false)
}

/** Seeds any newly placed Animate map objects on `afterMap` into existing saves of `worldId` that don't already have them. */
export function syncMapObjectBeings(worldId: string, mapId: string, previousObjectIds: ReadonlySet<string>, afterMap: MapData): void {
  const added = mapObjects(afterMap.layers).filter((o) => o.visible && isBeingMapObject(o) && !previousObjectIds.has(o.id))
  if (!added.length) return
  for (const meta of saves.list(worldId)) {
    const current = saves.read(meta.id)
    if (!current) continue
    const existingObjIds = new Set(
      allBeings(current)
        .filter((b) => b.entity.template.kind === 'map_object')
        .map((b) => b.entity.template.id)
    )
    let next = current
    let changed = false
    for (const obj of added) {
      if (existingObjIds.has(obj.id)) continue
      try {
        next = placeBeingFromObject(next, mapId, obj, objectSpot(afterMap, obj))
        changed = true
      } catch (err) {
        noteFailure(err, 'worlds', `Could not spawn "${obj.name}" as a being in save "${current.name}"`)
      }
    }
    if (changed) saves.write(next)
  }
}
