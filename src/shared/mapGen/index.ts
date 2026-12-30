// Everything a map graph needs to run, in the Seven window and in the engine alike: generators, materials,
// biomes, nodes and `.maprecipe` files (auto-discovered from their folders); every recipe is also a graph
// other graphs can run as a Subgraph.
import './registerGenerators'
import './mapPartWriter'
import './recipeLibrary'

import {
  registerMapGenBiome,
  registerMapGenMaterial,
  type MapGenBiomeDef,
  type MapGenMaterialDef
} from '../extensions/mapGen/materials'

const materialFiles = import.meta.glob<string>('./materials/*.json', { eager: true, query: '?raw', import: 'default' })
for (const raw of Object.values(materialFiles)) {
  registerMapGenMaterial(JSON.parse(raw) as MapGenMaterialDef)
}

const biomeFiles = import.meta.glob<string>('./biomes/*.json', { eager: true, query: '?raw', import: 'default' })
for (const raw of Object.values(biomeFiles)) {
  registerMapGenBiome(JSON.parse(raw) as MapGenBiomeDef)
}

import.meta.glob('./nodes/defs/*.ts', { eager: true })

import { registerMapRecipe } from '../extensions/mapGen/recipes'

const recipeFiles = import.meta.glob<string>('./recipes/*.maprecipe', { eager: true, query: '?raw', import: 'default' })
for (const [filePath, raw] of Object.entries(recipeFiles)) {
  const slug = filePath.split('/').pop()?.replace(/\.maprecipe$/i, '') ?? 'recipe'
  registerMapRecipe(raw, 'builtin', `builtin:${slug}`)
}

export { mapNodeRegistry, registerMapNode } from '../extensions/mapGen/nodes'
export { mapRecipeRegistry, registerMapRecipe } from '../extensions/mapGen/recipes'
export { mapGenBiomeRegistry, mapGenMaterialRegistry } from '../extensions/mapGen/materials'
