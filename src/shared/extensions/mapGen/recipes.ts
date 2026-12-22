import { parseMapRecipeDsl } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGraphs'
import { ExtensionRegistry, type RegisteredExtension } from '../registry'
import { mapNodeRegistry } from './nodes'

/**
 * A ready-made map graph offered in the Map Generator's recipe picker and runnable as a Subgraph.
 * Built-in ones live as `.maprecipe` files in `src/shared/mapGen/recipes/` (auto-discovered by glob);
 * Modules and `<SEVEN_HOME>/extensions/` register theirs from `.maprecipe` text or data via `mapGenSdk`.
 */
export interface MapRecipeDef extends RegisteredExtension {
  readonly id: string
  readonly name: string
  /** The picker group: Basic, Overworld, Dungeon, Hybrid, Stamp, Proof, or a group of its own. */
  readonly category: string
  readonly description: string
  /** What it makes (`island`, `frost`, `arena`); a map made from it starts with these. */
  readonly tags?: readonly string[]
  /** Picker position, low first. */
  readonly order?: number
  readonly graph: MapGraph
  /** Original `.maprecipe` source text, when registered from DSL. */
  readonly source?: string
}

export const mapRecipeRegistry = new ExtensionRegistry<MapRecipeDef>('mapRecipes')

/** Registers a recipe from a `MapRecipeDef` object or raw `.maprecipe` DSL text. */
export function registerMapRecipe(defOrText: MapRecipeDef | string, ownerId?: string | null, fallbackId?: string): () => void {
  if (typeof defOrText !== 'string') return mapRecipeRegistry.register(defOrText, ownerId ?? null)
  const parsed = parseMapRecipeDsl(defOrText, mapNodeRegistry, fallbackId)
  if (!parsed.recipe) {
    const first = parsed.errors[0]
    throw new Error(`Invalid .maprecipe${fallbackId ? ` (${fallbackId})` : ''}${first ? ` at line ${first.line}: ${first.message}` : ''}`)
  }
  const { meta, graph } = parsed.recipe
  return mapRecipeRegistry.register(
    {
      id: meta.id,
      name: meta.name,
      category: meta.category,
      description: meta.description,
      tags: meta.tags,
      ...(meta.order !== undefined ? { order: meta.order } : {}),
      graph,
      source: defOrText
    },
    ownerId ?? null
  )
}
