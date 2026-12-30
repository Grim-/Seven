import { partyMembers } from '@shared/game/save'
import { standOn } from '@shared/maps'
import { findSheet, getSheet } from '../../library/sheets'
import { arrivalSpot } from '../../worlds/arrivals'
import { bring } from '../../worlds/party'
import { saveInPlay } from '../../worlds/playLayer'
import { saves } from '../../worlds/saves'
import { WorldError, worlds } from '../../worlds/store'
import { registerSettledAct } from '../acts'
import { spotBeside } from '../placed'

registerSettledAct('recruit', (data, ctx, world) => {
  const named = String(data.sheet ?? '').trim()
  if (!named) throw new WorldError('Pick who joins.')
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('This world has no save to play in.')
  const sheet = getSheet(findSheet(named, world) ?? named)
  // Joining takes them out of the save they are playing in: Play asks first.
  if (sheet.save && sheet.save !== save.id) {
    ctx.outcome.view.push({ kind: 'recruit', data, target: ctx.token })
    return `${sheet.title} is playing in another save: Play asks before moving them.`
  }
  const near = [ctx.token ?? ctx.targetKey, ctx.actor, ...partyMembers(save)].filter((id) => id !== sheet.id)
  const isNew = sheet.save !== save.id
  if (isNew) bring(save.id, sheet.id)
  // Before anyone is on a map (a party being set up), they are where the World's main map has people arrive.
  const main = worlds.mainMap(world)
  const spot = spotBeside(world, near) ?? (main ? { map: main, ...arrivalSpot(world, main, save) } : null)
  if (spot) saves.change(save.id, (s) => ({ ...s, stand: standOn(s.stand, sheet.id, spot.map, { layer: spot.layer, at: spot.at }) }))
  if (isNew) ctx.outcome.view.push({ kind: 'recruited', data: { sheet: sheet.id, name: sheet.title } })
  return null
})
