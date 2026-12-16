import { cleanMapGraph, subgraphIds, swapSubgraphs, type MapGraph } from '@shared/mapGraphs'
import type { Kind } from '../library/kinds'
import { registerKind } from '../library/kindRegistry'
import { freeName } from '../library/packing'
import { mapGraphStore } from './store'

const describe = (g: MapGraph) =>
  [`# ${g.name}`, g.description ?? '', `${g.width}×${g.height} · ${g.nodes.length} nodes`].filter(Boolean).join('\n\n')

/** Saved map generator graphs: exported and imported as Seven cards, pulling the graphs they run as Subgraphs with them. */
export const mapGraphKind: Kind = {
  kind: 'mapgraph',
  aliases: ['map_graph', 'map_recipe'],
  group: 'Tools',
  label: 'Map Graph',
  plural: 'Map Graphs',
  icon: 'workflow',
  description: 'map generator graphs, usable as Subgraphs in other map graphs',
  parts: [],
  actions: [],
  inKindList: false,
  resolveOnly: true,
  exportable: true,
  available: () => true,
  search: () => [],
  exportEntries: () => mapGraphStore.list().map((g) => ({ kind: 'mapgraph', id: g.id, title: g.name, at: g.updatedAt || undefined })),
  resolve: (ref) => (mapGraphStore.has(ref) ? ref.trim() : null),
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
    return g ? describe(g) : id
  },
  export: (id) => {
    const g = mapGraphStore.get(id)
    if (!g) throw new Error(`Map Graph "${id}" not found.`)
    return { title: g.name, markdown: describe(g), json: g }
  },
  pack: (id) => mapGraphStore.get(id) ?? undefined,
  uses: (id) => {
    const g = mapGraphStore.get(id)
    return g ? subgraphIds(g).filter((sub) => sub !== id && mapGraphStore.has(sub)).map((sub) => ({ kind: 'mapgraph', id: sub })) : []
  },
  unpack: (value, how) => {
    const g = cleanMapGraph(value)
    if (!g) throw new Error('The Map Graph in this file is damaged.')
    const { nodes } = swapSubgraphs(g, (sub) => how.entry(sub, 'mapgraph'))
    const taken = new Set(mapGraphStore.list().map((x) => x.name.toLowerCase()))
    const name = how.replace ? g.name : freeName(g.name || 'Imported Map Graph', (n) => taken.has(n.toLowerCase()))
    return mapGraphStore.save({ ...g, nodes, name, id: how.replace ?? '' }).id
  }
}

registerKind(98, mapGraphKind)
