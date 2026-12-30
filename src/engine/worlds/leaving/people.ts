import { OnLeaveWorld } from '@shared/game/signals/movement/OnLeaveWorld'
import { signalWith } from '../../effects/run'
import { noteFailure } from '../../util/report'
import { inSave } from '../playLayer'
import { leaving } from './bus'

/** Whoever leaves hears it themself, and whatever they answer with happens in the save they are leaving. */
leaving.on(OnLeaveWorld.id, (payload) => {
  try {
    inSave(payload.save, () => signalWith(payload.world, { sheet: payload.who }, OnLeaveWorld, payload, { actorSheet: payload.who }))
  } catch (err) {
    noteFailure(err, 'play', 'Could not carry out what happens when someone leaves a world')
  }
})
