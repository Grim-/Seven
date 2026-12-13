import { aboard, onMap, putBeing } from '@shared/game/beings'
import { Vessel } from '@shared/game/components'
import { interactionDefs } from '@shared/game/components/InteractionPoint'
import { createComponents, spawn, type ComponentDef } from '@shared/game/core'
import type { MapPoint } from '@shared/game/core/params'
import { BEING_TEMPLATES, CHARACTER_TEMPLATES } from '@shared/game/templateKinds'
import { mapArea } from '@shared/maps'
import { gameCatalog } from '../../modules/game/characters'
import { maps } from '../maps/store'
import { formation } from './interiors'
import type { GameSave } from '@shared/game/save'
import { WorldError, worlds } from './store'

export function validatePoint(world: string, point: MapPoint) {
  const data = maps.get(point.map)
  if (!data || !worlds.mapUses(world).some(use => use.map === point.map)) throw new WorldError('Attach the selected map to this world first.')
  const { w, h } = mapArea(data)
  const { x, y } = point.at
  if (!(x >= 0 && x < w && y >= 0 && y < h)) throw new WorldError('The selected position is outside the map.')
  return data
}

export function placeBeing(save: GameSave, template: string, spot: MapPoint, crew: string[], points?: ComponentDef[]): GameSave {
  validatePoint(save.world, spot)
  const catalog = gameCatalog()
  function instantiate(kind: string, key: string) {
    const def = catalog.entity(kind, key)
    if (!def) throw new WorldError('Missing template: ' + key)
    return spawn(def, catalog)
  }
  const body = instantiate(BEING_TEMPLATES, template)
  for (const point of createComponents(interactionDefs(points))) body.add(point)
  const vessel = body.comp(Vessel)
  const deck = vessel?.interior
  if (vessel && !deck) throw new WorldError('Choose a boarding spawn for this vehicle.')
  const roles = vessel?.crew ?? []
  if (roles.length !== crew.length) throw new WorldError('The crew roster changed. Select the template again.')
  const staff = roles.map((member, index) => {
    member.params.member = crew[index]
    const person = instantiate(CHARACTER_TEMPLATES, member.member)
    member.actor = person.uid
    return { member, person }
  })
  let next = putBeing(save, {
    entity: body.toRecord(), presence: onMap(spot.map, spot.at),
    image: catalog.entity(BEING_TEMPLATES, template)?.image || String(vessel?.params.hullImage || '') || null
  })
  if (deck && vessel) {
    const data = validatePoint(save.world, deck)
    if (deck.map === spot.map) throw new WorldError('Choose an exterior map distinct from the interior.')
    if (staff.length >= vessel.capacity || staff.length < vessel.crewRequired) throw new WorldError('Check assigned crew, minimum crew and passenger capacity.')
    for (const [i, { member, person }] of staff.entries()) {
      const station = member.station
      if (station && station.map !== deck.map) throw new WorldError('Crew stations must be on the deck map.')
      if (station) validatePoint(save.world, station)
      const at = station?.at ?? formation(data, deck.at, vessel.capacity - 1 - i)
      next = putBeing(next, { entity: person.toRecord(), presence: aboard(body.uid, at) })
    }
  }
  return next
}
