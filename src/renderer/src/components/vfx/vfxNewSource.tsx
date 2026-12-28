import { useEffect, useMemo, useState } from 'react'
import { Copy, Plus, Sparkles } from 'lucide-react'
import { createDefaultVfxPrefab, type VfxSpace } from '@shared/vfx'
import { vfxGraphOf } from '@shared/vfx/graph/prefab'
import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { formatVfxRecipe } from '@shared/graphTypes'
import type { VfxGraph } from '@shared/vfxGraphs'
import { failed } from '../../lib/notify'
import { useExtensions } from '../../lib/useExtensions'
import { toast } from '../../store/toasts'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import type { StudioNewEntries, StudioNewSource } from '../studio/studioTypes'
import { Segmented } from '../ui'
import { VfxPreviewThumb } from './VfxPreviewThumb'

export const newVfxId = () => `vfx_${Date.now().toString(36)}`

export function copyVfxRecipe(graph: VfxGraph): void {
  void navigator.clipboard
    .writeText(formatVfxRecipe(graph, vfxNodeRegistry, { includePositions: false }))
    .then(() => toast.success('Copied .vfxrecipe', `"${graph.name}" copied to clipboard.`))
    .catch(failed('Could not copy .vfxrecipe'))
}

function useVfxEntries(open: (graph: VfxGraph) => void): StudioNewEntries {
  useEffect(ensureVfxPrefabStoreLoaded, [])
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const recipes = useExtensions(vfxRecipeRegistry)
  const [space, setSpace] = useState<VfxSpace>('world')
  const cards = useMemo(
    () =>
      recipes.map((r) => {
        const prefab = prefabs.find((p) => p.id === r.id) ?? null
        return {
          id: r.id,
          name: r.name,
          description: r.description,
          category: r.category,
          tags: r.tags,
          badge: r.space,
          thumb: (live: boolean) => <VfxPreviewThumb prefab={prefab} cacheKey={`${r.id}:recipe`} live={live} />
        }
      }),
    [recipes, prefabs]
  )

  return {
    starts: [
      {
        id: 'blank',
        name: 'Blank Effect',
        description: 'VFX Root wired to a starter emitter.',
        icon: <Plus className="h-4 w-4" />,
        badge: space,
        create: () => open(vfxGraphOf(createDefaultVfxPrefab({ name: 'Custom Effect', space })))
      }
    ],
    recipes: cards,
    options: (
      <Segmented
        value={space}
        onChange={setSpace}
        options={[
          { value: 'world', label: 'World', hint: 'Space for a Blank Effect' },
          { value: 'projectile', label: 'Projectile', hint: 'Space for a Blank Effect' },
          { value: 'screen', label: 'Screen', hint: 'Space for a Blank Effect' }
        ]}
      />
    ),
    create: (id) => {
      const base = vfxRecipeRegistry.get(id)?.build()
      if (base) open({ ...structuredClone(base), id: newVfxId(), builtin: undefined, updatedAt: Date.now() })
    },
    recipeMenu: (r) => {
      const recipe = vfxRecipeRegistry.get(r.id)
      return recipe ? [{ label: 'Copy .vfxrecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyVfxRecipe(recipe.build()) }] : []
    }
  }
}

/** The VFX studio's New: Blank Effect, then every `.vfxrecipe`. Opens the new graph unsaved in the editor. */
export function vfxNewSource(open: (graph: VfxGraph) => void): StudioNewSource {
  return { id: 'vfx', label: 'Effects', icon: <Sparkles className="h-4.5 w-4.5" />, useEntries: () => useVfxEntries(open) }
}
