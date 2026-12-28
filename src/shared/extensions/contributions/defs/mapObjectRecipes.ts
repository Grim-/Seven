import { declareRecipeFiles } from '../../recipeFiles'
import { MapObjectRecipeDef, mapObjectRecipeRegistry } from '../../mapObjects/recipes'

declareRecipeFiles({ kind: 'mapObjectRecipes', suffix: '.mapobjectrecipe', what: 'Map object recipe', registry: mapObjectRecipeRegistry, read: (code, id) => new MapObjectRecipeDef(code, id) })
