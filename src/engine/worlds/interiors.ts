import { seatsOf, type GameSave } from '@shared/game/save'
import { spawnGroup } from '@shared/game/interior'
import { cleanStand, mapArea, placeSpot, standOn, type MapData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { maps } from '../maps/store'
import { assertOutOfCombat } from './battleGate'
import { WorldError, worlds } from './store'

type Spot = { map: string; at: Point }

export const crewOf = (save: GameSave): string[] => seatsOf(save).map(seat => seat.controls)

export function formation(data: MapData, origin: Point, index: number): Point {
  const area = mapArea(data)
  const columns = Math.max(1, Math.floor(area.w / data.tile.w))
  const rows = Math.max(1, Math.floor(area.h / data.tile.h))
  return {
    x: (origin.x + (index % columns) * data.tile.w) % Math.max(1, area.w),
    y: (origin.y + (Math.floor(index / columns) % rows) * data.tile.h) % Math.max(1, area.h)
  }
}

// Only the active instance contributes its spawned actors to the playable map.
function swapSpawns(save: GameSave, destination: GameSave, map: string): GameSave {
  const stand = { ...destination.stand }
  const active = { ...stand[map] }
  const records = { ...destination.records }
  const outgoing = spawnGroup(save, map)
  const incoming = spawnGroup(destination, map)
  const leaving = { ...records[outgoing] }
  const arriving = { ...records[incoming] }
  for (const [id, record] of Object.entries(leaving)) {
    const actor = record?.creature
    if (typeof actor !== 'string' || !active[actor]) continue
    leaving[id] = { ...record, standing: active[actor] }
    delete active[actor]
  }
  for (const [id, record] of Object.entries(arriving)) {
    if (!record?.standing || typeof record.creature !== 'string') continue
    const { standing, ...rest } = record
    Object.assign(active, cleanStand({ [record.creature]: standing }))
    arriving[id] = rest
  }
  records[outgoing] = leaving
  records[incoming] = arriving
  stand[map] = active
  return { ...destination, stand, records }
}

export function enterInterior(save: GameSave, host: string, entrance: Spot, map: string, place: string, spawn?: Point): GameSave {
  assertOutOfCombat(save, 'enter an interior')
  if (save.interior) throw new WorldError('Leave the current interior first.')
  const members = crewOf(save)
  if (!members.length) throw new WorldError('There is no party to enter.')
  const use = worlds.mapUses(save.world).find(u => u.map === map)
  const data = use && maps.get(map)
  if (!use || !data) throw new WorldError('This interior is not a map in this world.')
  const area = mapArea(data)
  const start = spawn ?? placeSpot(use, place) ?? { x: area.w / 2, y: area.h / 2 }
  const stand = members.reduce((positions, member, i) => standOn(positions, member, map, formation(data, start, i)), save.stand)
  return swapSpawns(save, { ...save, stand, interior: { host, map, entrance, members } }, map)
}

export function leaveInterior(save: GameSave, host: string, exit: Spot): GameSave {
  assertOutOfCombat(save, 'leave an interior')
  const visit = save.interior
  if (!visit || visit.host !== host) throw new WorldError('The party is not inside.')
  const data = maps.get(exit.map)
  if (!data) throw new WorldError('The exit map is unavailable.')
  const stand = visit.members.reduce((positions, member, i) => standOn(positions, member, exit.map, formation(data, exit.at, i)), save.stand)
  const { interior: _left, ...outside } = save
  return swapSpawns(save, { ...outside, stand }, visit.map)
}
