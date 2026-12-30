import { withPropertyValues } from '@shared/graphTypes'
import { graphAtSize } from '@shared/mapGen/nodes/graph'
import type { MapGraph } from '@shared/mapGraphs'

/** How a recipe is set to run: its exposed properties' values (by property id) and its seed, each left out at its default. The size it makes is the map's (`makeSize`). */
export interface RecipeSettings {
  values: Record<string, unknown>
  seed?: string
}

export const NO_SETTINGS: RecipeSettings = { values: {} }

/** Whether anything differs from the recipe's own defaults. */
export const settingsChanged = (s: RecipeSettings): boolean => s.seed !== undefined ||Object.keys(s.values).length > 0

/** The graph a recipe runs as with these settings, making `size` (its own size without one). */
export const recipeGraphWith = (graph: MapGraph, s: RecipeSettings, size: { width: number; height: number } | null): MapGraph => {
  const valued = withPropertyValues(graph, s.values)
  const set = size ? graphAtSize(valued, size) : valued
  return s.seed === undefined ? set : { ...set, seed: s.seed }
}

/** `s` with one property set (undefined puts it back to its default). */
export function withSetting(s: RecipeSettings, id: string, value: unknown): RecipeSettings {
  const values = { ...s.values }
  if (value === undefined) delete values[id]
  else values[id] = value
  return { ...s, values }
}
