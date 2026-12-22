import { useMemo } from 'react'
import { Box, Plus } from 'lucide-react'
import { blankStoredMapObject, type StoredMapObject } from '@shared/game/mapObjects'
import { mapObjectRecipeRegistry } from '@shared/extensions/mapObjects/recipes'
import '@shared/game/mapObjectRecipes'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useExtensions } from '../../lib/useExtensions'
import type { StudioNewEntries, StudioNewSource } from '../studio/studioTypes'

/** A fresh id, so a new object never replaces one with the same name. */
export const newMapObjectId = () => `obj_${Date.now().toString(36)}`

/** Saves a new map object under a fresh id and opens it. */
export function createMapObject(object: StoredMapObject, open: (object: StoredMapObject) => void): Promise<void> {
  return engine('mapObjects.save', { object: { ...object, id: newMapObjectId(), updatedAt: Date.now() } })
    .then(open)
    .catch(failed(`Could not make "${object.name}"`))
}

function useMapObjectEntries(open: (object: StoredMapObject) => void): StudioNewEntries {
  const registered = useExtensions(mapObjectRecipeRegistry)
  const recipes = useMemo(() => [...registered].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name)), [registered])
  return {
    starts: [
      {
        id: 'blank',
        name: 'Blank Object',
        description: 'No picture, no pieces: a solid 32×32 footprint.',
        icon: <Plus className="h-4 w-4" />,
        create: () => createMapObject({ ...blankStoredMapObject(), name: 'New Object' }, open)
      }
    ],
    recipes: recipes.map((r) => ({ id: r.id, name: r.name, description: r.description, tags: r.tags, icon: <Box className="h-4 w-4" /> })),
    create: (recipeId) => {
      const recipe = mapObjectRecipeRegistry.get(recipeId)
      if (!recipe) return failed('Could not make that object')(new Error(`No map object recipe "${recipeId}".`))
      return createMapObject(recipe.build(), open)
    }
  }
}

/** Map Object Studio's New: a blank object or one of the `.mapobjectrecipe` starters. */
export function mapObjectNewSource(open: (object: StoredMapObject) => void): StudioNewSource {
  return { id: 'map_object', label: 'Map Object', icon: <Box className="h-4 w-4" />, useEntries: () => useMapObjectEntries(open) }
}
