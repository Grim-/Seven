import { cleanStoredMapObject, type StoredMapObject } from '../../game/mapObjects'
import { parseMapObjectRecipe, type MapObjectRecipe } from '../../graphTypes/mapObjectRecipeDsl'
import { ExtensionRegistry } from '../registry'
import { declareRecipeFiles } from '../recipeFiles'

/** A ready-made map object, from a `.mapobjectrecipe` file or a Module. */
export class MapObjectRecipeDef {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly tags: readonly string[]
  readonly order?: number
  readonly recipe: MapObjectRecipe

  constructor(source: string, fallbackId: string) {
    const res = parseMapObjectRecipe(source, fallbackId)
    if (!res.recipe) throw new Error(`Invalid map object recipe "${fallbackId}": ${res.errors.map((e) => `L${e.line}: ${e.message}`).join('; ')}`)
    this.recipe = res.recipe
    this.id = res.recipe.meta.id
    this.name = res.recipe.meta.name
    this.description = res.recipe.meta.description
    this.tags = res.recipe.meta.tags
    this.order = res.recipe.meta.order
  }

  /** A new stored map object made from this recipe, with no picture yet. */
  build(name: string = this.name): StoredMapObject {
    const { collision, size, collisionBox, comps } = this.recipe
    const built = cleanStoredMapObject({ name, image: '', size, collision, collisionBox, comps: structuredClone(comps), description: this.description, tags: this.tags })
    if (!built) throw new Error(`Map object recipe "${this.id}" has no name.`)
    return built
  }
}

export const mapObjectRecipeRegistry = new ExtensionRegistry<MapObjectRecipeDef>('mapObjectRecipes')

export function registerMapObjectRecipe(def: MapObjectRecipeDef, owner?: string): () => void {
  return mapObjectRecipeRegistry.register(def, owner)
}

declareRecipeFiles({ kind: 'mapObjectRecipes', suffix: '.mapobjectrecipe', what: 'Map object recipe', registry: mapObjectRecipeRegistry, read: (code, id) => new MapObjectRecipeDef(code, id) })
