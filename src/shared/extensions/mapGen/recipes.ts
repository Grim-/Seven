import type { GraphEdgeDoc } from '@shared/graphTypes'
import type { MapGraph, MapGraphNode } from '@shared/mapGraphs'
import { ExtensionRegistry } from '../registry'

/**
 * A ready-made map graph offered in the Map Generator's recipe picker and runnable as a Subgraph. One class
 * per file in `src/shared/mapGen/recipes/` (each file ends `registerMapRecipe(new X())`), or registered by a
 * Module or `<SEVEN_HOME>/extensions/` file through the editor SDK.
 */
export abstract class MapRecipeDef {
  abstract readonly id: string
  abstract readonly name: string
  /** The picker group: Basic, Overworld, Dungeon, Hybrid, Stamp, Proof, or a group of its own. */
  abstract readonly category: string
  abstract readonly description: string
  /** Picker position, low first. */
  readonly order?: number
  /** The map's width and height in tiles. */
  readonly size: number = 64
  /** Seed text; by default the last part of the id with `-7`. */
  readonly seed?: string
  abstract nodes(): MapGraphNode[]
  abstract edges(): GraphEdgeDoc[]

  /** The recipe's graph, carrying the recipe's own id, name and description. */
  build(): MapGraph {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      width: this.size,
      height: this.size,
      seed: this.seed ?? `${this.id.split(':').pop()}-7`,
      nodes: this.nodes(),
      edges: this.edges()
    }
  }
}

export const mapRecipeRegistry = new ExtensionRegistry<MapRecipeDef>('mapRecipes')

export function registerMapRecipe(def: MapRecipeDef, ownerId?: string | null): () => void {
  return mapRecipeRegistry.register(def, ownerId ?? null)
}
