import { formatMapRecipeDsl, graphTakes } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { cleanMapGraph, subgraphIds, swapSubgraphs, type MapGraph } from '@shared/mapGraphs'
import { tagLine, tagsMatch } from '@shared/tags'
import type { Kind } from '../library/kinds'
import { registerKind } from '../library/kindRegistry'
import { freeName } from '../library/packing'
import { mapGraphStore } from './store'

/** What a graph does to a map, for agents: makes one, or changes the map it is run on. */
const use = (g: MapGraph) => (graphTakes(g, mapNodeRegistry) ? 'Changes a map: run it on an existing generated map' : 'Makes a map')

const describe = (g: MapGraph) =>
  [`# ${g.name}`, g.description ?? '', `${use(g)} · ${g.width}×${g.height} · ${g.nodes.length} nodes`, tagLine(g.tags)].filter(Boolean).join('\n\n')

const fullDsl = (g: MapGraph) =>
  [describe(g), '```maprecipe\n' + formatMapRecipeDsl(g, mapNodeRegistry).trimEnd() + '\n```'].join('\n\n')

/** Saved map generator recipes: searchable by agents, exported/imported as Seven cards, bundles, JSON, or `.maprecipe` files. */
export const mapGraphKind: Kind = {
  kind: 'mapgraph',
  aliases: ['map_graph', 'map_recipe', 'maprecipe'],
  group: 'Tools',
  label: 'Map Recipe',
  plural: 'Map Recipes',
  icon: 'workflow',
  description: 'map generator recipes (node graphs): each makes a map or changes one it is run on; usable as Subgraphs or exported as .maprecipe / JSON / Seven bundles',
  parts: [],
  actions: [],
  inKindList: false,
  resolveOnly: false,
  exportable: true,
  available: () => true,
  search: (query, limit) => {
    const q = query.trim().toLowerCase()
    return mapGraphStore
      .list()
      .filter((g) => !q || g.name.toLowerCase().includes(q) || (g.description ?? '').toLowerCase().includes(q) || tagsMatch(g.tags, q))
      .slice(0, limit)
      .map((g) => ({ kind: 'mapgraph', id: g.id, title: g.name, at: g.updatedAt || undefined, ...(g.tags ? { tags: g.tags } : {}) }))
  },
  exportEntries: () => mapGraphStore.list().map((g) => ({ kind: 'mapgraph', id: g.id, title: g.name, at: g.updatedAt || undefined })),
  resolve: (ref) => {
    const t = ref.trim()
    if (mapGraphStore.has(t)) return t
    const byName = mapGraphStore.list().find((g) => g.name.toLowerCase() === t.toLowerCase())
    return byName ? byName.id : null
  },
  title: (id) => mapGraphStore.get(id)?.name ?? id,
  line: (id) => {
    const g = mapGraphStore.get(id)
    return g ? `${g.width}×${g.height} · ${g.nodes.length} nodes` : id
  },
  card: (id) => {
    const g = mapGraphStore.get(id)
    return g ? describe(g) : id
  },
  full: (id) => {
    const g = mapGraphStore.get(id)
    return g ? fullDsl(g) : id
  },
  export: (id) => {
    const g = mapGraphStore.get(id)
    if (!g) throw new Error(`Map Recipe "${id}" not found.`)
    return { title: g.name, markdown: fullDsl(g), json: g }
  },
  pack: (id) => mapGraphStore.get(id) ?? undefined,
  uses: (id) => {
    const g = mapGraphStore.get(id)
    return g ? subgraphIds(g).filter((sub) => sub !== id && mapGraphStore.has(sub)).map((sub) => ({ kind: 'mapgraph', id: sub })) : []
  },
  unpack: (value, how) => {
    const g = cleanMapGraph(value)
    if (!g) throw new Error('The Map Recipe in this file is damaged.')
    const { nodes } = swapSubgraphs(g, (sub) => how.entry(sub, 'mapgraph'))
    const taken = new Set(mapGraphStore.list().map((x) => x.name.toLowerCase()))
    const name = how.replace ? g.name : freeName(g.name || 'Imported Map Recipe', (n) => taken.has(n.toLowerCase()))
    return mapGraphStore.save({ ...g, nodes, name, id: how.replace ?? '' }).id
  }
}

registerKind(98, mapGraphKind)
