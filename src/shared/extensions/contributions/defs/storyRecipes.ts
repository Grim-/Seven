import { declareRecipeFiles } from '../../recipeFiles'
import { storyRecipeRegistry, TextStoryRecipeDef } from '../../storyboards/recipes'

declareRecipeFiles({ kind: 'storyRecipes', suffix: '.storyrecipe', what: 'Story recipe', registry: storyRecipeRegistry, read: (code, id) => new TextStoryRecipeDef(code, id) })
