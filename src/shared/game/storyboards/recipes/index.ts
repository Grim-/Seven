import { TextStoryRecipeDef, registerStoryRecipe } from '../../../extensions/storyboards/recipes'

const rawRecipes = import.meta.glob<string>('./builtin/*.storyrecipe', {
  query: '?raw',
  import: 'default',
  eager: true
})

let loaded = false

/** Registers all built-in `.storyrecipe` presets into `storyRecipeRegistry` (idempotent). */
export function registerBuiltinStoryRecipes(): void {
  if (loaded) return
  loaded = true
  for (const [filePath, source] of Object.entries(rawRecipes)) {
    const file = filePath.split('/').pop() ?? filePath
    const fallbackId = file.replace(/\.storyrecipe$/i, '')
    registerStoryRecipe(new TextStoryRecipeDef(source, fallbackId), 'builtin')
  }
}

registerBuiltinStoryRecipes()
