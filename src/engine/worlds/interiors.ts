import { seatsOf, type GameSave } from '@shared/game/save'
import { spawnGroup } from '@shared/game/interior'
import { cleanStand, mapBounds, spaceArea, type MapSpace } from '@shared/maps'
import type { Point } from '@shared/shapes'

export const crewOf = (save: GameSave): string[] => seatsOf(save).map(seat => seat.controls)

/** Where the `index`th of a group stands around `origin` in one map layer: past its right or bottom edge, they go on from its left or top. */
export function formation(data: MapSpace, origin: Point, index: number): Point {
  const box = mapBounds(data)
  const { columns, rows } = spaceArea(data)
  return {
    x: box.x + ((origin.x - box.x + (index % columns) * data.tile.w) % box.w),
    y: box.y + ((origin.y - box.y + (Math.floor(index / columns) % rows) * data.tile.h) % box.h)
  }
}

// Only the active instance contributes its spawned actors to the playable map.
export function swapSpawns(save: GameSave, destination: GameSave, map: string): GameSave {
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
