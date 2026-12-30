import { partyMembers, type GameSave } from '@shared/game/save'
import { findSheet, getSheet } from '../../library/sheets'
import { saveInPlay } from '../../worlds/playLayer'
import { WorldError } from '../../worlds/store'
import { performRest } from '../../worlds/time'
import { registerSettledAct, type ActContext } from '../acts'
import { thingSpot } from '../placed'

/** The party, its leader first, and whoever else with game data is in the same map layer as them. */
function restingWith(save: GameSave): string[] {
  const party = partyMembers(save)
  const here = party[0] ? thingSpot(save.world, party[0]) : null
  const near = here ? Object.entries(save.stand[here.map] ?? {}).filter(([, s]) => s.layer === here.layer).map(([id]) => id) : []
  return [...new Set([...party, ...near])].filter((id) => {
    const sheet = findSheet(id, save.world)
    return Boolean(sheet && getSheet(sheet).game)
  })
}

function rest(kind: 'short' | 'long', data: Record<string, unknown>, ctx: ActContext, world: string): string {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('This world has no save to play in.')
  const { save: _rested, ...came } = performRest(save.id, {
    kind,
    sheets: restingWith(save),
    safe: data.safe === true,
    setRespawn: data.setsRespawn === true,
    ambushModifier: typeof data.ambushModifier === 'number' ? data.ambushModifier : 1,
    wellRestedBuff: typeof data.wellRestedBuff === 'string' ? data.wellRestedBuff : '',
    label: typeof data.label === 'string' && data.label ? data.label : 'Field Camp'
  })
  ctx.outcome.view.push({ kind: 'rested', data: { kind, ...came } })
  return came.message
}

registerSettledAct('short_rest', (data, ctx, world) => rest('short', data, ctx, world))
registerSettledAct('long_rest', (data, ctx, world) => rest('long', data, ctx, world))
