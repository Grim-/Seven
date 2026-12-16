import { mapRecipeRegistry, type MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import { registerMapGraph } from './nodes/library'

// Every registered recipe is a graph other graphs can run as a Subgraph, following the recipe registry live.
const live = new Map<string, { def: MapRecipeDef; off: () => void }>()

function sync(): void {
  const list = mapRecipeRegistry.list()
  const ids = new Set(list.map((r) => r.id))
  for (const [id, entry] of live) {
    if (ids.has(id)) continue
    entry.off()
    live.delete(id)
  }
  for (const def of list) {
    const had = live.get(def.id)
    if (had?.def === def) continue
    had?.off()
    live.set(def.id, { def, off: registerMapGraph({ id: def.id, label: def.name, description: def.description, group: def.category, order: def.order, graph: def.build() }) })
  }
}

mapRecipeRegistry.subscribe(sync)
sync()
