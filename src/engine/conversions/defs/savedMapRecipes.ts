import fs from 'node:fs'
import { cleanMapGraph, type MapGraph } from '@shared/mapGraphs'
import { mapGraphStore } from '../../mapGraphs/store'
import { PLACES_FILE, places } from '../../user/places'
import { readBytes } from '../../util/fs'
import { registerConversion } from '../registry'

/** Where the Map Generator used to keep its saved recipes: one remembered view setting. */
const LEGACY_KEY = 'view.mapGenerator.savedRecipes.v1'

interface LegacyRecipe {
  name: string
  description: string
  graph: MapGraph
}

function legacyRecipes(): LegacyRecipe[] {
  const raw = places.get()[LEGACY_KEY]
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r: unknown) => {
    if (!r || typeof r !== 'object') return []
    const rec = r as Record<string, unknown>
    const name = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'Saved graph'
    const graph = cleanMapGraph(rec.graph, typeof rec.id === 'string' ? rec.id : undefined)
    return graph ? [{ name, description: typeof rec.description === 'string' ? rec.description : '', graph }] : []
  })
}

registerConversion({
  id: 'saved-map-recipes-to-map-graphs',
  domain: 'map-recipes',
  title: 'Turn saved map recipes into Map Graphs',
  description:
    'Recipes saved in the Map Generator were kept as a view setting. They become Map Graphs: listed in the graph library, usable as Subgraphs and by Run Map Graph on boards, and exportable as cards.',
  inspect() {
    const list = legacyRecipes()
    if (!list.length) return null
    return {
      affects: [...list.map((r) => `${r.name} → mapgraphs/`), 'Removes the old saved-recipes setting once each graph is verified']
    }
  },
  collectBackup() {
    return fs.existsSync(PLACES_FILE) ? [{ name: 'places.json', data: readBytes(PLACES_FILE) }] : []
  },
  apply() {
    const list = legacyRecipes()
    if (!list.length) return
    const taken = new Set(mapGraphStore.list().map((g) => g.id))
    for (const r of list) {
      const id = taken.has(r.graph.id) ? '' : r.graph.id
      const saved = mapGraphStore.save({ ...r.graph, id, name: r.name, description: r.description || r.graph.description })
      if (!mapGraphStore.has(saved.id)) throw new Error(`Verification failed for map graph "${r.name}".`)
      taken.add(saved.id)
    }
    places.remove(LEGACY_KEY)
    return { summary: `Turned ${list.length} saved ${list.length === 1 ? 'recipe' : 'recipes'} into Map Graphs.` }
  }
})
