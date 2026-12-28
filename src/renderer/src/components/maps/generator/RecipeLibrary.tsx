import { useMemo } from 'react'
import type { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import { PictureLibrary, type LibraryChoice } from '../../canvasEditor/PictureGrid'
import { MapRecipeThumb } from './RecipeGallery'
import { RECIPE_USE_LABEL, recipeUseOf } from './recipeUse'

/** Map recipes as pictures to pick from: searched by name, group and tag (and Make / Apply to a map), the recent first. */
export function RecipeLibrary({ recipes, value, recent, onPick }: { recipes: readonly MapRecipeDef[]; value: string | null; recent?: readonly string[]; onPick: (id: string) => void }) {
  const choices = useMemo<LibraryChoice[]>(
    () =>
      recipes.map((r) => ({
        value: r.id,
        label: r.name,
        hint: r.description,
        group: r.category,
        tags: [...(r.tags ?? []), RECIPE_USE_LABEL[recipeUseOf(r.graph)]],
        picture: <MapRecipeThumb recipe={r} className="h-full w-full" />
      })),
    [recipes]
  )
  return <PictureLibrary choices={choices} value={value} recent={recent} onPick={onPick} />
}
