import { declareRecipeFiles } from '../../recipeFiles'
import { logicRecipeRegistry, TextLogicRecipeDef } from '../../logicBoards/recipes'

declareRecipeFiles({ kind: 'logicRecipes', suffix: '.logicrecipe', what: 'Logic recipe', registry: logicRecipeRegistry, read: (code, id) => new TextLogicRecipeDef(code, id) })
