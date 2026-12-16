import { inlineKey, type GraphEdgeDoc } from '@shared/graphTypes'
import type { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import type { MapGraph, MapGraphNode } from '../mapGraphs'

export interface MapGenRecipe {
  id: string
  name: string
  category: string
  description: string
  graph: MapGraph
  builtin?: boolean
}

/** A registered recipe as the picker lists it, with its graph built. */
export const recipeOf = (def: MapRecipeDef): MapGenRecipe => ({ id: def.id, name: def.name, category: def.category, description: def.description, builtin: true, graph: def.build() })

/** The Volcano recipe's id: a preset of its own, and a Subgraph in other recipes. */
export const VOLCANO_GRAPH = 'builtin:proof:volcano'

/** The node id of an overworld shaper (`shaper_<id>`). */
export const shaperNode = (id: string) => `shaper_${id.replace(/^overworld:/, '').replace(/[^a-z0-9_]/gi, '_')}`

/** A node with inline port values (`inline`, by port) and settings (`params`). */
export const node = (id: string, kind: string, x: number, y: number, inline: Record<string, unknown> = {}, params: Record<string, unknown> = {}): MapGraphNode => ({
  id,
  kind,
  x,
  y,
  params: { ...Object.fromEntries(Object.entries(inline).map(([port, v]) => [inlineKey(port), v])), ...params }
})

/** Wires written `from.port → to.port`; a part of an output is `from.port.part`, a part of an input `to.port.part`. */
export const wires = (...list: string[]): GraphEdgeDoc[] =>
  list.map((w, i) => {
    const [from, to] = w.split('→').map((s) => s.trim().split('.'))
    return { id: `e${i + 1}`, fromNodeId: from[0], fromPort: from.slice(1).join('.'), toNodeId: to[0], toPort: to.slice(1).join('.') }
  })

export const root = (size: number) => node('n_root', 'root', 60, 180, { size: [size, size] })
export const output = (x: number, y: number, layerName: string) => node('n_out', 'map_output', x, y, {}, { layerName })

/** A Temperate island from the Stamped shaper, as node `n_land`. */
export const island = (x = 340) => node('n_land', shaperNode('stamped'), x, 180, { biome: 'temperate' })
