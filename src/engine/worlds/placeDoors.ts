import { placedKey } from '@shared/effects'
import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { parentOf } from '@shared/game/geography'
import { mapStateKey, type PlaceVisit } from '@shared/game/interior'
import { buildNavGrid } from '@shared/game/nav'
import type { GameSave } from '@shared/game/save'
import { mapArea, placeContext, mapInPlay, mapObjects, mapUseInPlay, objectCenter, standOn, type WorldMapUse } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { PLACE_TYPE_KEY, worldLink } from '@shared/world'
import { splitNpcRef } from '@shared/worldNpcs'
import { assertOutOfCombat } from './battleGate'
import { npcs } from './npcs'
import { saves } from './saves'
import { WorldError, worlds } from './store'

export interface Passage {
  map: string
  at: Point
  visit?: PlaceVisit
}

function activeMap(save: GameSave, use: WorldMapUse, places: Record<string, Record<string, unknown>>) {
  const map = placeContext(use, places, save.placeVisit?.place ?? null, save.flags)
  const instance = mapStateKey(save, map.id)
  return mapInPlay(map, mapUseInPlay(use, save.flags), save.flags,
    id => save.thingFlags[placedKey({ map: instance, id })] ?? {}, save.mapLayers?.[instance])
}

function requireOpen(map: ReturnType<typeof activeMap>, at: Point, label: string) {
  const area = mapArea(map)
  const grid = buildNavGrid(map)
  if (at.x < 0 || at.y < 0 || at.x >= area.w || at.y >= area.h || !grid.open(...grid.cellOf(at))) {
    throw new WorldError(label + ' is blocked or outside ' + map.name)
  }
}

export function planPassage(save: GameSave, place: string, doorId: string | undefined, leave: boolean,
  uses: WorldMapUse[], places: Record<string, Record<string, unknown>>, leader: string): Passage {
  assertOutOfCombat(save, 'enter or leave a Place')
  if (save.interior) throw new WorldError('Leave the current interior first.')
  const current = save.placeVisit
  const returns = current?.returns ?? []
  if (leave) {
    const frame = returns.at(-1)
    if (!current || current.place !== place || !frame) throw new WorldError('There is no return path from this Place.')
    worlds.validatePlaceVisit(save.world, current)
    const source = uses.find(u => u.map === frame.map)
    if (!source) throw new WorldError('Missing return map ' + frame.map)
    const visit = frame.place ? { place: frame.place, map: frame.map, returns: returns.slice(0, -1) } : undefined
    requireOpen(activeMap({ ...save, placeVisit: visit }, source, places), frame.at, 'Return point')
    return { map: frame.map, at: frame.at, visit }
  }

  const source = uses.find(u => u.entrances?.[place])
  if (!source || parentOf(places, place) !== (current?.place ?? null) || (current && current.map !== source.map)) {
    throw new WorldError('This Place cannot be entered from here.')
  }
  const entry = mapUseInPlay(source, save.flags).entrances?.[place]
  const door = entry?.doors.find(d => d.id === doorId)
  if (!entry || !door) throw new WorldError('Select an available entrance for this Place.')
  const outside = activeMap(save, source, places)
  const object = mapObjects(outside.layers).find(o => o.id === entry.object && o.visible)
  if (!object) throw new WorldError('This entrance is unavailable.')
  const center = objectCenter(object, outside.layers)
  const approach = interactionPoint(center, [door.approach], door.id)
  const position = save.stand[source.map]?.[leader]?.at
  requireOpen(outside, approach, 'Approach point')
  if (!position || Math.abs(position.x - approach.x) > 1 || Math.abs(position.y - approach.y) > 1) {
    throw new WorldError('Move to ' + door.label + ' before entering.')
  }
  const at = { x: center.x + door.returnOffset.x, y: center.y + door.returnOffset.y }
  requireOpen(outside, at, 'Return point')
  const target = uses.find(u => u.map === door.destination)
  if (!target) throw new WorldError('Missing destination for ' + door.label)
  const frame = { map: source.map, place: current?.place ?? null, object: entry.object, door: door.id, at }
  const visit = { map: target.map, place, returns: [...returns, frame] }
  worlds.validatePlaceVisit(save.world, visit)
  requireOpen(activeMap({ ...save, placeVisit: visit }, target, places), door.arrival, 'Arrival point')
  return { map: target.map, at: door.arrival, visit }
}

export function moveThroughDoor(id: string, party: string[], passage: Passage): void {
  saves.change(id, save => {
    const where = passage.visit ? worldLink(save.world, PLACE_TYPE_KEY, passage.visit.place) : ''
    const characters = { ...save.characters }
    const nextNpcs = { ...save.npcs }
    let stand = save.stand
    for (const actor of party) {
      stand = standOn(stand, actor, passage.map, passage.at)
      const npc = splitNpcRef(actor)
      if (npc) {
        const record = npcs.get(npc.id, save.world, 'play')
        nextNpcs[npc.id] = { ...nextNpcs[npc.id], story: { ...record.story, where } }
      } else if (characters[actor]) {
        characters[actor] = { ...characters[actor], where }
      }
    }
    return { ...save, stand, characters, npcs: nextNpcs, placeVisit: passage.visit }
  })
}
