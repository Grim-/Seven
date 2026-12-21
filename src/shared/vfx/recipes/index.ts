import { registerVfxRecipe, TextVfxRecipeDef } from '../../extensions/vfx/recipes'

const builtinFiles = import.meta.glob('./builtin/*.vfxrecipe', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

for (const [filePath, raw] of Object.entries(builtinFiles)) {
  const fallbackId = filePath.split('/').pop()?.replace(/\.vfxrecipe$/i, '') ?? 'vfx_recipe'
  registerVfxRecipe(new TextVfxRecipeDef(raw, fallbackId), 'builtin')
}
