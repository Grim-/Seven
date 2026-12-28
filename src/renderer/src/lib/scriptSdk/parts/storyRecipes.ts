import { StoryRecipeDef, TextStoryRecipeDef, registerStoryRecipe, storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import { scriptSdkParts } from '../scriptSdkParts'

/** Storyboard recipes, as `.storyrecipe` text or a programmatic `StoryRecipeDef`. */
scriptSdkParts.register(
  {
    id: 'storyRecipes',
    offer: (ownerId) => ({ StoryRecipeDef, TextStoryRecipeDef, registerStoryRecipe: (def: StoryRecipeDef) => registerStoryRecipe(def, ownerId) }),
    clear: (ownerId) => void storyRecipeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
