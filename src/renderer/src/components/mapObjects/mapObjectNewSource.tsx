import { useMemo } from 'react'
import { Box, Plus } from 'lucide-react'
import { blankStoredMapObject, type StoredMapObject } from '@shared/game/mapObjects'
import { mapObjectRecipeRegistry } from '@shared/extensions/mapObjects/recipes'
import '@shared/game/mapObjectRecipes'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useExtensions } from '../../lib/useExtensions'
import type { StudioNewEntries, StudioNewSource } from '../studio/studioTypes'

const DRAFT_PREFIX = 'draft:'

interface MapObjectDraft {
  object: StoredMapObject
  /** Original starter recipe name when opened from a template. */
  fromTemplate?: string
}

const drafts = new Map<string, MapObjectDraft>()

/** A fresh id, so a new object never replaces one with the same name. */
export const newMapObjectId = () => `obj_${Date.now().toString(36)}`

/** True when `id` refers to an unsaved in-memory Map Object Studio draft. */
export const isMapObjectDraftId = (id: string | null | undefined): boolean => Boolean(id?.startsWith(DRAFT_PREFIX))

/** Stashes an unsaved map object draft in memory so opening a blank object or starter never litters the vault. */
export function stashMapObjectDraft(object: StoredMapObject, fromTemplate?: string): StoredMapObject {
  const id = `${DRAFT_PREFIX}${newMapObjectId()}`
  const draft: StoredMapObject = { ...structuredClone(object), id }
  drafts.set(id, { object: draft, ...(fromTemplate ? { fromTemplate } : {}) })
  return draft
}

export function getMapObjectDraft(id: string): MapObjectDraft | null {
  return drafts.get(id) ?? null
}

export function clearMapObjectDraft(id: string): void {
  drafts.delete(id)
}

/** Saves a new map object under a fresh id and opens it. */
export function createMapObject(object: StoredMapObject, open: (object: StoredMapObject) => void): Promise<void> {
  return engine('mapObjects.save', { object: { ...object, id: newMapObjectId(), updatedAt: Date.now() } })
    .then(open)
    .catch(failed(`Could not make "${object.name}"`))
}

function useMapObjectEntries(open: (object: StoredMapObject) => void): StudioNewEntries {
  const registered = useExtensions(mapObjectRecipeRegistry)
  const cards = useMemo(
    () =>
      [...registered]
        .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name))
        .map((r) => ({ id: r.id, name: r.name, description: r.description, tags: r.tags, icon: <Box className="h-4 w-4" /> })),
    [registered]
  )
  return {
    starts: [
      {
        id: 'blank',
        name: 'Blank Object',
        description: 'No picture, no pieces: a solid 32×32 footprint.',
        icon: <Plus className="h-4 w-4" />,
        create: () => {
          open(stashMapObjectDraft({ ...blankStoredMapObject(), name: 'New Object' }))
        }
      }
    ],
    recipes: cards,
    create: (recipeId) => {
      const recipe = mapObjectRecipeRegistry.get(recipeId)
      if (!recipe) {
        failed('Could not open that object template')(new Error(`No map object recipe "${recipeId}".`))
        return
      }
      open(stashMapObjectDraft(recipe.build(), recipe.name))
    }
  }
}

/** Map Object Studio's New: a blank object or one of the `.mapobjectrecipe` starters (kept as an unsaved draft until saved). */
export function mapObjectNewSource(open: (object: StoredMapObject) => void): StudioNewSource {
  return { id: 'map_object', label: 'Map Object', icon: <Box className="h-4 w-4" />, useEntries: () => useMapObjectEntries(open) }
}
