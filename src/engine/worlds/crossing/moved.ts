import { aboard, beingOf, moveBeing, onMap } from '@shared/game/beings'
import { CrossingError, visitOf, wayAfter, wayBack, whereIs, type CameFrom, type Landing } from '@shared/game/crossing'
import { partyMembers, type GameSave } from '@shared/game/save'
import { standOn } from '@shared/maps'
import { PLACE_TYPE_KEY, worldLink } from '@shared/world'
import { splitNpcRef } from '@shared/worldNpcs'
import { swapSpawns } from '../interiors'
import { npcs } from '../npcs'

/** The save with someone's own way back replaced; an empty one is not kept. */
export function withWay(save: GameSave, who: string, way: CameFrom[] | undefined): GameSave {
  const { [who]: _old, ...others } = save.cameFrom ?? {}
  const cameFrom = way?.length ? { ...others, [who]: way } : others
  return { ...save, cameFrom: Object.keys(cameFrom).length ? cameFrom : undefined }
}

/** The save with the Place someone is at. */
function withWhere(save: GameSave, who: string, where: string): GameSave {
  const npc = splitNpcRef(who)
  if (npc) {
    const story = npcs.find(npc.id, npc.world, 'play')?.story ?? { where: '', threads: [], sessions: [] }
    return { ...save, npcs: { ...save.npcs, [npc.id]: { ...save.npcs[npc.id], story: { ...story, where } } } }
  }
  const held = save.characters[who]
  return held ? { ...save, characters: { ...save.characters, [who]: { ...held, where } } } : save
}

/** Everyone in `who` where they land: their spot, their Place, their way back, and which vessel they are in. Reads nothing back from disk and changes nothing else. */
export function moved(save: GameSave, who: readonly string[], landings: readonly Landing[], world: string): GameSave {
  let next = save
  who.forEach((id, i) => {
    const land = landings[i]
    if (land.at) {
      const { map, layer, at } = land.at
      const from = whereIs(save, id)
      const way = wayBack(save, id)
      const left = from && { ...(land.returnTo?.map === from.map ? land.returnTo : from), place: visitOf(save, id)?.place ?? null }
      next = beingOf(save, id)
        ? moveBeing(next, id, land.host ? aboard(land.host, { layer, at }) : onMap({ map, layer, at }))
        : { ...next, stand: standOn(next.stand, id, map, { layer, at }) }
      next = withWay(next, id, land.back ? way.slice(0, -1) : wayAfter(way, left, { map, place: land.inside }))
    }
    if (land.where !== undefined) next = withWhere(next, id, land.where ? worldLink(world, PLACE_TYPE_KEY, land.where) : '')
  })
  return withInterior(save, next, who, landings)
}

/** Which vessel or container the party is in, now that some went in or came out. The creatures of its inside come and go with it. */
function withInterior(save: GameSave, next: GameSave, who: readonly string[], landings: readonly Landing[]): GameSave {
  const party = new Set(partyMembers(save))
  const was = save.interior
  const left = new Set(who.filter((_, i) => landings[i].at && landings[i].host !== was?.host))
  const staying = was?.members.filter((id) => !left.has(id)) ?? []
  const going = who.flatMap((id, i) => {
    const { host, at } = landings[i]
    return host && at && party.has(id) ? [{ id, host, map: at.map, entrance: landings[i].returnTo }] : []
  })
  const into = going[0]
  if (into && staying.length && was?.host !== into.host) throw new CrossingError('Leave the current interior first.')
  if (!was && !into) return next
  const members = [...new Set([...staying, ...going.map((g) => g.id)])]
  let voyages = next.voyages
  if (was && voyages?.[was.host]) {
    const { [was.host]: voyage, ...others } = voyages
    voyages = staying.length ? { ...others, [was.host]: { ...voyage, aboard: voyage.aboard.filter((id) => !left.has(id)) } } : others
  }
  if (staying.length && was) return { ...next, voyages, interior: { ...was, members } }
  const { interior: _left, ...outside } = next
  const out: GameSave = { ...outside, voyages, ...(into?.entrance ? { interior: { host: into.host, map: into.map, entrance: into.entrance, members } } : {}) }
  const spawned = was ? swapSpawns(save, out, was.map) : out
  return into && into.map !== was?.map ? swapSpawns(save, spawned, into.map) : spawned
}
