import { placedKey } from '@shared/effects'
import { mapObjects } from '@shared/maps'
import { engine } from '../../lib/ipc'
import { targetSources, type PlayTarget } from '../../game/targets'

const placedTarget = (map: string, id: string, name: string, note: string): PlayTarget => ({ id: placedKey({ map, id }), name, group: 'On the map', note, link: null, ref: { placed: { map, id } } })

targetSources.add({
  id: 'placed',
  module: 'world',
  name: 'Things on the map',
  order: 30,
  list: async ({ world }) => {
    if (!world) return []
    const uses = await engine('worlds.outlineUses', { id: world })
    return uses.flatMap((use) =>
      mapObjects(use.instance.layers)
        .filter((t) => (t.comps ?? []).length > 0)
        .map((t) => placedTarget(use.map, t.id, t.name, use.instance.name))
    )
  }
})
