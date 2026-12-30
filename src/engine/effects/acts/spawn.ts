import { summon } from '../../worlds/blueprints'
import { WorldError } from '../../worlds/store'
import { registerSettledAct, type ActContext } from '../acts'
import { spotBeside } from '../placed'

/** Puts a creature on the map beside whoever or whatever the effect acts on, else beside who set it off. */
export function summonBeside(world: string, data: Record<string, unknown>, ctx: ActContext): string {
  const spot = spotBeside(world, [ctx.token ?? ctx.targetKey, ctx.actor])
  if (!spot) throw new WorldError('Nobody it could appear beside is on a map.')
  return summon(world, String(data.creature ?? '').trim(), String(data.faction ?? ''), spot)
}

registerSettledAct('spawn_creature', (data, ctx, world) => {
  summonBeside(world, data, ctx)
  return null
})
