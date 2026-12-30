import { startBattle } from '../../worlds/battle'
import { assertOutOfCombat } from '../../worlds/battleGate'
import { saveInPlay } from '../../worlds/playLayer'
import { WorldError } from '../../worlds/store'
import { registerSettledAct, whoOf } from '../acts'
import { thingSpot } from '../placed'
import { summonBeside } from './spawn'

registerSettledAct('start_combat', (data, ctx, world) => {
  assertOutOfCombat(saveInPlay(world, true), 'start another fight')
  const who = whoOf(ctx)
  const spot = who ? thingSpot(world, who) : null
  if (!who || !spot) throw new WorldError('Whoever is to fight is not on a map.')
  const foe = summonBeside(world, data, { ...ctx, token: who })
  startBattle({ world, map: spot.map, initiatorId: who, targetIds: [foe] })
  return null
})
