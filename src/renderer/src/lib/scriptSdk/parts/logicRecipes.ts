import { LogicRecipeDef, TextLogicRecipeDef, logicRecipeRegistry, registerLogicRecipe } from '@shared/extensions/logicBoards/recipes'
import { scriptSdkParts } from '../scriptSdkParts'

/** Logic Board recipes, as `.logicrecipe` text or a programmatic `LogicRecipeDef`. */
scriptSdkParts.register(
  {
    id: 'logicRecipes',
    offer: (ownerId) => ({ LogicRecipeDef, TextLogicRecipeDef, registerLogicRecipe: (def: LogicRecipeDef) => registerLogicRecipe(def, ownerId) }),
    clear: (ownerId) => void logicRecipeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
