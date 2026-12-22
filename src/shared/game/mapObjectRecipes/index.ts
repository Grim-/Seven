import { MapObjectRecipeDef, registerMapObjectRecipe } from '../../extensions/mapObjects/recipes'

const rawRecipes = import.meta.glob<string>('./builtin/*.mapobjectrecipe', { query: '?raw', import: 'default', eager: true })

let loaded = false

/** Registers the built-in `.mapobjectrecipe` starters (idempotent). */
export function registerBuiltinMapObjectRecipes(): void {
  if (loaded) return
  loaded = true
  for (const [filePath, source] of Object.entries(rawRecipes)) {
    const file = filePath.split('/').pop() ?? filePath
    registerMapObjectRecipe(new MapObjectRecipeDef(source, file.replace(/\.mapobjectrecipe$/i, '')), 'builtin')
  }
}

registerBuiltinMapObjectRecipes()
