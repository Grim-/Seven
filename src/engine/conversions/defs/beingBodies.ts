import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { onMap, putBeing } from '@shared/game/beings'
import { Bond, Containment, Forms, Vessel } from '@shared/game/components'
import { restoreComponent, type ComponentRecord } from '@shared/game/core'
import { mapStateKey } from '@shared/game/interior'
import type { GameSave } from '@shared/game/save'
import { offMaps } from '@shared/maps'
import { npcActorId } from '@shared/worldNpcs'
import { readBytes, readJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { standingOf } from '../../worlds/forms/body'
import { npcs } from '../../worlds/npcs'
import { saves } from '../../worlds/saves'
import { withWaiting } from '../pieceLists'
import { registerConversion } from '../registry'

function upgrade(save: GameSave) {
  let count = 0
  let next = structuredClone(save)
  const inners = new Set<string>()
  function visit(records: ComponentRecord[]) {
    for (const record of records) {
      const component = restoreComponent(record)
      if (component instanceof Bond && component.out) inners.add(component.innerUid)
      if (component instanceof Containment) {
        for (const occupant of component.sealed) {
          if (occupant.home && !occupant.home.site) {
            occupant.home.site = 'npc'
            count++
          }
          visit(occupant.record.comps)
        }
        if (component.sealed.length) record.state.sealed = component.sealed
      }
      visit(record.comps)
    }
  }
  for (const state of [...Object.values(next.characters), ...Object.values(next.npcs)]) {
    if (state?.game) visit(state.game.comps)
  }
  for (const [id, state] of Object.entries(next.npcs)) {
    const entity = state?.game
    if (!entity || !state) continue
    const actor = npcActorId(save.world, id)
    const spot = standingOf(next, actor)
    if (!spot || save.party?.includes(actor)) continue
    const comps = entity.comps.map(restoreComponent)
    const vessel = comps.find((c): c is Vessel => c instanceof Vessel)
    const manifested = comps.some(c => c instanceof Forms && c.shell)
    if (!vessel && !manifested && !inners.has(entity.uid)) continue
    if (next.beings?.[entity.uid]) throw new Error('Duplicate Being in ' + save.id + ': ' + entity.uid)
    const template = npcs.find(id, save.world, 'template')
    next = putBeing({ ...next, stand: offMaps(next.stand, actor), npcs: { ...next.npcs, [id]: null } }, {
      entity: { ...entity, name: state.title ?? template?.title ?? entity.name },
      presence: onMap(spot), image: state.image ?? template?.image,
      faction: state.faction ?? template?.faction, disposition: state.disposition ?? template?.disposition
    })
    const trip = next.voyages?.[entity.uid]
    if (trip && vessel?.interiorMap) {
      const map = vessel.interiorMap
      next.interior = { host: entity.uid, map, entrance: spot, members: trip.aboard }
      const instance = mapStateKey(next, map)
      for (const states of [next.mapLayers, next.spawnerStates]) {
        if (!states?.[map]) continue
        if (states[instance]) throw new Error('Duplicate interior in ' + save.id)
        Object.assign(states, { [instance]: states[map] })
        delete states[map]
      }
    }
    count++
  }
  return { next, count }
}

function affected() {
  return saves.all().map(read => ({ ...upgrade(read), read })).filter(file => file.count > 0)
}

const fileOf = (save: GameSave) => path.join(dataRoot, 'saves', save.id + '.json')

registerConversion({
  id: 'map-presence-bodies-v1',
  domain: 'map-presence-bodies',
  title: 'Move independent bodies into Beings',
  description: 'Keep map positions, forms, occupants and active voyages with their bodies.',
  blocking: true,
  inspect() {
    const files = affected()
    return files.length ? { affects: files.map(({ next, count }) => 'saves/' + next.id + '.json (' + count + ' records)') } : null
  },
  collectBackup() {
    return affected().map(({ next }) => ({ name: 'saves/' + next.id + '.json', data: readBytes(fileOf(next)) }))
  },
  apply() {
    for (const { next, read } of affected()) {
      const written = saves.write(withWaiting(next, readJson<Record<string, unknown>>(fileOf(next), {}), read))
      const disk = readJson<unknown>(fileOf(next), null)
      if (!isDeepStrictEqual(disk, JSON.parse(JSON.stringify(written)))) throw new Error('Could not verify ' + next.id)
      npcs.emit('changed', next.world)
    }
  }
})
