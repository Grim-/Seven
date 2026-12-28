import { graphTakes } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapGraph } from '@shared/mapGraphs'

/** What a map graph does: creates a brand-new map from scratch (`make`), or modifies an existing map (`change`). */
export type RecipeUse = 'make' | 'change'

export interface MapGraphKindMeta {
  use: RecipeUse
  label: string
  plural: string
  short: string
  purpose: string
  badge: string
  topBar: string
  rail: string
  text: string
  dot: string
}

export const MAP_GRAPH_KINDS: Record<RecipeUse, MapGraphKindMeta> = {
  make: {
    use: 'make',
    label: 'Map Generator',
    plural: 'Map Generators',
    short: 'Generator',
    purpose: 'Creates a brand-new map from scratch',
    badge: 'border-accent/45 bg-accent/12 text-accent',
    topBar: 'border-b-accent/45 border-l-2 border-l-accent',
    rail: 'border-l-accent',
    text: 'text-accent',
    dot: 'bg-accent'
  },
  change: {
    use: 'change',
    label: 'Map Mutator',
    plural: 'Map Mutators',
    short: 'Mutator',
    purpose: 'Modifies an existing map (terrain, biomes, weather, or added land)',
    badge: 'border-tint-cyan/50 bg-tint-cyan/12 text-tint-cyan',
    topBar: 'border-b-tint-cyan/55 border-l-2 border-l-tint-cyan',
    rail: 'border-l-tint-cyan',
    text: 'text-tint-cyan',
    dot: 'bg-tint-cyan'
  }
}

export const RECIPE_USE_LABEL: Record<RecipeUse, string> = {
  make: MAP_GRAPH_KINDS.make.label,
  change: MAP_GRAPH_KINDS.change.label
}

export const RECIPE_USES = (['make', 'change'] as const).map((value) => ({ value, label: MAP_GRAPH_KINDS[value].plural }))

/** Whether a map graph creates a new map (`make`) or mutates an existing one (`change`), determined from its entry node. */
export const recipeUseOf = (graph: MapGraph): RecipeUse => (graphTakes(graph, mapNodeRegistry) ? 'change' : 'make')
