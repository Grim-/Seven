import { seatsOf, type GameSave } from '@shared/game/save'
import { splitNpcRef } from '@shared/worldNpcs'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError } from './store'

function inGame(save: GameSave, actor: string): boolean {
  const npc = splitNpcRef(actor)
  return npc ? Boolean(save.npcs[npc.id]) : actor in save.characters
}

export function takeSeat(world: string, seatId: string, controls: string): GameSave {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('There is no game in play for this world.')
  const seats = seatsOf(save)
  const seat = seats.find((s) => s.seatId === seatId)
  if (!seat) throw new WorldError('There is no such seat in the party.')
  if (seat.controls === controls) return save
  if (seats.some((s) => s.controls === controls)) throw new WorldError('Someone in the party already steers that body.')
  if (!inGame(save, controls)) throw new WorldError('That body is not in this game.')
  const next = seats.map((s) => (s === seat ? { ...s, controls } : s))
  const written = saves.write({ ...save, seats: next, party: next.map((s) => s.controls) })
  npcs.emit('changed', world)
  return written
}
