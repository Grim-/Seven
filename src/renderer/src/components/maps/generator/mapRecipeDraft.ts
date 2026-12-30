import { create } from 'zustand'
import { graphEvalKey } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGraphs'
import { graphAtSize } from '@shared/mapGen/nodes/graph'

/** The map recipe open on Map Studio's landing page: no map is made from it until the user asks for one. */
export interface MapRecipeDraft {
  graph: MapGraph
  /** As it was opened, to tell whether it was changed. */
  from: MapGraph
  /** Counts up with each recipe opened, so the editor starts over on the new one. */
  opened: number
}

/** Names the open recipe's unsaved changes (`leaveKey`). */
export const MAP_RECIPE_WORK = 'map-recipe-draft'

let opened = 0

export const useMapRecipeDraft = create<{ draft: MapRecipeDraft | null }>(() => ({ draft: null }))

export const openMapRecipeDraft = (graph: MapGraph): void => useMapRecipeDraft.setState({ draft: { graph, from: graph, opened: ++opened } })

/** Keeps the editor's changes, so they are still there after looking at another page. */
export const editMapRecipeDraft = (graph: MapGraph): void => useMapRecipeDraft.setState(({ draft }) => ({ draft: draft && { ...draft, graph } }))

export const closeMapRecipeDraft = (): void => useMapRecipeDraft.setState({ draft: null })

/** Whether `graph` was changed from the recipe it came from (one of `recipes`); its map size and seed don't count. */
export function changedFromRecipe(graph: MapGraph, recipes: readonly MapGraph[]): boolean {
  const recipe = recipes.find((r) => r.id === graph.id)
  if (!recipe) return true
  const key = (g: MapGraph) => graphEvalKey(graphAtSize(g, graph), { name: g.name, description: g.description, tags: g.tags })
  return key(recipe) !== key(graph)
}
