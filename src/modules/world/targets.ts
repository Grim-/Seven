import { placedKey } from '@shared/effects'
import { mapObjects } from '@shared/maps'
import { thingsInSpaces } from '@shared/mapLayers/completeMap'
import { actorLink, npcActorId } from '@shared/worldNpcs'
import { playTargetSources, type PlayTargetCandidate } from '../../engine/cards/targets'
import { npcs } from '../../engine/worlds/npcs'
import { worlds } from '../../engine/worlds/store'

function worldPlaced(world: string): PlayTargetCandidate[] {
  const out: PlayTargetCandidate[] = []
  for (const use of worlds.outlineUses(world)) {
    for (const trig of thingsInSpaces(use.instance, 'triggers')) {
      const ref = { placed: { map: use.map, id: trig.id } }
      out.push({ id: placedKey(ref.placed), name: trig.name, link: trig.name, ref, sheetId: null, hittable: false })
    }
    for (const obj of mapObjects(use.instance.layers)) {
      if (!obj.name?.trim()) continue
      const ref = { placed: { map: use.map, id: obj.id } }
      out.push({ id: placedKey(ref.placed), name: obj.name, link: obj.name, ref, sheetId: null, hittable: (obj.comps?.length ?? 0) > 0 })
    }
  }
  return out
}

playTargetSources.add({
  id: 'world-targets',
  module: 'world',
  name: 'World targets',
  order: 10,
  list: (ctx) => {
    if (!ctx.world) return []
    const worldNpcs: PlayTargetCandidate[] = npcs
      .list(ctx.world, 'play')
      .filter((n) => !n.archetype)
      .map((n) => {
        const actorId = npcActorId(ctx.world!, n.id)
        return {
          id: `sheet:${actorId}`,
          name: n.title,
          link: actorLink(actorId),
          ref: { sheet: actorId },
          sheetId: actorId,
          hittable: Boolean(n.game)
        }
      })
    return [...worldNpcs, ...worldPlaced(ctx.world)]
  }
})
