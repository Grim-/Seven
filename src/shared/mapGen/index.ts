// Everything a map graph needs to run, in the Seven window and in the engine alike: generators, materials,
// biomes, nodes and recipes (auto-discovered from their folders); every recipe is also a graph other graphs
// can run as a Subgraph.
import './registerGenerators'
import './mapPartWriter'
import './recipeLibrary'

import.meta.glob('./materials/*.ts', { eager: true })
import.meta.glob('./biomes/*.ts', { eager: true })
import.meta.glob('./nodes/defs/*.ts', { eager: true })
import.meta.glob('./recipes/*.ts', { eager: true })

export { mapNodeRegistry, registerMapNode } from '../extensions/mapGen/nodes'
export { mapRecipeRegistry, registerMapRecipe } from '../extensions/mapGen/recipes'
export { mapGenBiomeRegistry, mapGenMaterialRegistry } from '../extensions/mapGen/materials'
