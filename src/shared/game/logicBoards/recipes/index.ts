import { TextLogicRecipeDef, registerLogicRecipe } from '../../../extensions/logicBoards/recipes'

const rawRecipes = import.meta.glob<string>('./builtin/*.logicrecipe', {
  query: '?raw',
  import: 'default',
  eager: true
})

let loaded = false

/** Registers all built-in `.logicrecipe` presets into `logicRecipeRegistry` (idempotent). */
export function registerBuiltinLogicRecipes(): void {
  if (loaded) return
  loaded = true
  for (const [filePath, source] of Object.entries(rawRecipes)) {
    const file = filePath.split('/').pop() ?? filePath
    const fallbackId = file.replace(/\.logicrecipe$/i, '')
    registerLogicRecipe(new TextLogicRecipeDef(source, fallbackId), 'builtin')
  }
}

registerBuiltinLogicRecipes()
