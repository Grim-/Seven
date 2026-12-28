import { depthLabel, worldLayerJoins, worldLayerOf, worldLayersInOrder, type WorldLayerDef } from '@shared/worldLayers'
import { PLACE_TYPE_KEY } from '@shared/world'
import { findPartyMap } from './partyWalk'
import { worlds } from './store'

/** A world's world layers as agents read them: each layer top first with its maps, the places joining them, and where the party is. */
export function describeWorldLayers(world: string): string {
  const layers = worlds.worldLayers(world)
  const uses = worlds.outlineUses(world)
  const places = worlds.entities(world, PLACE_TYPE_KEY, false)
  const mapName = (map: string) => uses.find((u) => u.map === map)?.instance.name ?? map
  const layerName = (id: string | null) => (id ? layers.find((l) => l.id === id)?.name ?? id : 'no layer')
  const madeFrom = (map: string) => uses.find((u) => u.map === map)?.template
  const maps = (list: readonly string[]) => (list.length ? list.map((m) => `${mapName(m)} (${m}, from @map:${madeFrom(m)})`).join(', ') : 'no maps')
  const unlayered = uses.map((u) => u.map).filter((m) => !worldLayerOf(layers, m))
  const lines = [
    `World layers of ${world}, top first:`,
    ...worldLayersInOrder(layers).map((l: WorldLayerDef) => `- ${l.name} (${l.id}, ${depthLabel(l.depth)}): ${maps(l.maps)}`),
    ...(unlayered.length || !layers.length ? [`- On no layer: ${maps(unlayered)}`] : [])
  ]
  const joins = worldLayerJoins(layers, uses)
  lines.push(joins.length ? 'Joined by:' : 'No place joins two layers.')
  for (const j of joins) {
    const place = String(places[j.place]?.Name || j.place)
    lines.push(`- ${place} (${j.place}) door ${j.label} (${j.door}): ${mapName(j.fromMap)} on ${layerName(j.from)} → ${mapName(j.toMap)} on ${layerName(j.to)}`)
  }
  const party = findPartyMap(world)
  lines.push(party ? `The party is on ${mapName(party)} (${party}), on ${layerName(worldLayerOf(layers, party)?.id ?? null)}.` : 'No party is on a map.')
  return lines.join('\n')
}
