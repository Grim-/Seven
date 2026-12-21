import type { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import type { MapGraph } from '../mapGraphs'

export interface MapGenRecipe {
  id: string
  name: string
  category: string
  description: string
  graph: MapGraph
  builtin?: boolean
}

/** A registered recipe as the picker lists it. */
export const recipeOf = (def: MapRecipeDef): MapGenRecipe => ({
  id: def.id,
  name: def.name,
  category: def.category,
  description: def.description,
  builtin: true,
  graph: def.graph
})
