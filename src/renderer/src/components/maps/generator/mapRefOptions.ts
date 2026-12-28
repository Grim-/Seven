import { activeUse, writeMapRef, type StoredMapRef } from '@shared/mapGen/mapRef'
import { collisionLayersIn } from '@shared/mapLayers/collision'
import type { MapData } from '@shared/maps'
import { engine } from '../../../lib/ipc'
import type { BrowseOption } from '../../ui'

/** Says why a map can't be read as made (`undefined` when it can), shown beside it. */
const notMade = (map: { generator?: unknown; made?: unknown }) => (map.generator || map.made ? undefined : 'Not from a graph')

/** A stored map, then each map inside it on its own when it holds more than one (at any depth). */
function mapAndInside(ref: StoredMapRef, map: MapData, group: string): BrowseOption[] {
  const inside = collisionLayersIn(map.layers)
  return [
    { value: writeMapRef(ref), label: map.name, group, note: notMade(map) },
    ...(inside.length > 1 ? inside.map((l) => ({ value: writeMapRef({ ...ref, inside: l.id }), label: `${map.name} › ${l.name}`, group, note: notMade(l) })) : [])
  ]
}

/**
 * Every map a map reference can name (`writeMapRef`): each Blueprint, then each World's Active Map and its maps, each
 * with the maps inside it. Read from outlines only, never a map's chunks.
 */
export async function loadMapRefOptions(): Promise<BrowseOption[]> {
  const [blueprints, worlds] = await Promise.all([engine('maps.list'), engine('worlds.list')])
  const [outlines, perWorld] = await Promise.all([
    Promise.all(blueprints.map((m) => engine('maps.outline', { id: m.id }))),
    Promise.all(worlds.map(async (w) => ({ world: w, uses: await engine('worlds.outlineUses', { id: w.id }) })))
  ])
  return [
    ...outlines.flatMap((o) => (o ? mapAndInside({ kind: 'blueprint', map: o.map.id }, o.map, 'Blueprints') : [])),
    ...perWorld.flatMap(({ world, uses }) => [
      { value: writeMapRef({ kind: 'active', world: world.id }), label: 'Active Map (Play)', group: world.name, note: activeUse(world, uses)?.instance.name },
      ...uses.flatMap((u) => mapAndInside({ kind: 'world', world: world.id, map: u.map }, u.instance, world.name))
    ])
  ]
}
