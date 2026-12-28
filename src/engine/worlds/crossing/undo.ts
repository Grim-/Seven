import { visitOf, whereIs, type Crossed } from '@shared/game/crossing'
import { beingOf, moveBeing, type PresenceRecord } from '@shared/game/beings'
import { partyMembers, type GameSave } from '@shared/game/save'
import { offMaps, standOn, type WorldSpot } from '@shared/maps'
import { splitNpcRef } from '@shared/worldNpcs'
import { activeBattleOf } from '../battleGate'
import { swapSpawns } from '../interiors'
import { npcs } from '../npcs'
import { saves } from '../saves'
import { WorldError } from '../store'
import { withWay } from './moved'

type Interior = GameSave['interior']

/** Someone as they were before a crossing, and the map it left them on. */
interface Before {
  who: string
  spot: WorldSpot | null
  presence: PresenceRecord | null
  /** The Place they were at; undefined when the save kept none for them. */
  where: string | undefined
  way: NonNullable<GameSave['cameFrom']>[string] | undefined
  landed: string | null
}

interface Remembered {
  save: string
  people: Before[]
  /** The vessel or container the party was in before and after, when the crossing changed it, and the voyage it was on. */
  inside: { before: Interior; after: Interior; voyage: NonNullable<GameSave['voyages']>[string] | undefined } | null
}

/** How many crossings can still be taken back. */
const KEPT = 50
const done = new Map<string, Remembered>()

const whereOf = (save: GameSave, who: string): string | undefined => {
  const npc = splitNpcRef(who)
  return npc ? save.npcs[npc.id]?.story?.where : save.characters[who]?.where
}

/** Keeps what a crossing changed, so it can be taken back. */
export function remember(id: string, before: GameSave, after: GameSave, who: readonly string[]): void {
  const inside = JSON.stringify(before.interior) !== JSON.stringify(after.interior)
  done.set(id, {
    save: before.id,
    people: who.map((person) => ({
      who: person,
      spot: whereIs(before, person),
      presence: beingOf(before, person)?.presence ?? null,
      where: whereOf(before, person),
      way: before.cameFrom?.[person],
      landed: whereIs(after, person)?.map ?? null
    })),
    inside: inside ? { before: before.interior, after: after.interior, voyage: before.voyages?.[before.interior?.host ?? ''] } : null
  })
  for (const old of [...done.keys()].slice(0, -KEPT)) done.delete(old)
}

function withWhereBack(save: GameSave, who: string, where: string | undefined): GameSave {
  const npc = splitNpcRef(who)
  if (!npc) {
    const held = save.characters[who]
    return held && where !== undefined ? { ...save, characters: { ...save.characters, [who]: { ...held, where } } } : save
  }
  const state = save.npcs[npc.id]
  if (!state) return save
  const { story, ...rest } = state
  return { ...save, npcs: { ...save.npcs, [npc.id]: story && where !== undefined ? { ...rest, story: { ...story, where } } : rest } }
}

function restored(save: GameSave, was: Before): GameSave {
  let next = save
  if (was.presence) next = moveBeing(next, was.who, was.presence)
  else next = { ...next, stand: was.spot ? standOn(next.stand, was.who, was.spot.map, { layer: was.spot.layer, at: was.spot.at }) : offMaps(next.stand, was.who) }
  return withWay(withWhereBack(next, was.who, was.where), was.who, was.way)
}

function insideAgain(save: GameSave, back: GameSave, { before, after, voyage }: NonNullable<Remembered['inside']>): GameSave {
  if (save.interior?.host !== after?.host) throw new WorldError('The party has gone somewhere else since.')
  const voyages = { ...back.voyages }
  if (after && after.host !== before?.host) delete voyages[after.host]
  if (before && voyage) voyages[before.host] = voyage
  const next: GameSave = { ...back, interior: before, voyages }
  if (before?.host === after?.host) return next
  return [...new Set([after?.map, before?.map])].reduce<GameSave>((s, map) => (map ? swapSpawns(save, s, map) : s), next)
}

/** Puts everyone a crossing moved back where they were. The time it took stays spent. Refused once any of them has gone on from there. */
export function takeBackCrossing(world: string, id: string): Pick<Crossed, 'people' | 'map' | 'place'> {
  const kept = done.get(id)
  const save = kept ? saves.read(kept.save) : null
  if (!kept || !save || save.world !== world) throw new WorldError('That can no longer be taken back.')
  if (activeBattleOf(save)) throw new WorldError('Not while there is a battle.')
  const gone = kept.people.find(({ who, landed }) => (whereIs(save, who)?.map ?? null) !== landed)
  if (gone) throw new WorldError(`${npcs.find(gone.who, world, 'play')?.title ?? gone.who} has gone somewhere else since.`)
  const back = kept.people.reduce(restored, save)
  const written = saves.write(kept.inside ? insideAgain(save, back, kept.inside) : back)
  done.delete(id)
  npcs.emit('changed', world)
  const people = kept.people.map(({ who }) => ({ who, map: whereIs(written, who)?.map ?? null }))
  const lead = partyMembers(written).find((who) => people.some((p) => p.who === who)) ?? people[0]?.who
  return { people, map: people.find((p) => p.who === lead)?.map ?? null, place: visitOf(written, lead)?.place ?? null }
}
