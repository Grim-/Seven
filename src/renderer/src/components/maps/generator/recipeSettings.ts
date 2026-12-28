import { withPropertyValues } from '@shared/graphTypes'
import { graphAtSize } from '@shared/mapGen/nodes/graph'
import type { MapGraph } from '@shared/mapGraphs'

/** How a recipe is set to run: its exposed properties' values (by property id), its seed and the size it makes, each left out at its default. */
export interface RecipeSettings {
  values: Record<string, unknown>
  seed?: string
  /** Width and height in tiles, for a recipe that makes a map. */
  size?: [number, number]
}

export const NO_SETTINGS: RecipeSettings = { values: {} }

/** Whether anything differs from the recipe's own defaults. */
export const settingsChanged = (s: RecipeSettings): boolean => s.seed !== undefined || s.size !== undefined || Object.keys(s.values).length > 0

/** The graph a recipe runs as with these settings. */
export const recipeGraphWith = (graph: MapGraph, s: RecipeSettings): MapGraph => {
  const valued = withPropertyValues(graph, s.values)
  const set = s.size ? graphAtSize(valued, { width: s.size[0], height: s.size[1] }) : valued
  return s.seed === undefined ? set : { ...set, seed: s.seed }
}

/** `s` with one property set (undefined puts it back to its default). */
export function withSetting(s: RecipeSettings, id: string, value: unknown): RecipeSettings {
  const values = { ...s.values }
  if (value === undefined) delete values[id]
  else values[id] = value
  return { ...s, values }
}
