import { useEffect, useMemo, useState } from 'react'
import { Copy, Eye, Grid, ImagePlus, Map as MapIcon } from 'lucide-react'
import { ANY_ZOOM, type ImageLayerData, type MapData, type MapMeta, type TileLayerData } from '@shared/maps'
import { formatMapRecipeDsl } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { mapRecipeRegistry, type MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import '@shared/mapGen'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useExtensions } from '../../lib/useExtensions'
import { useLive } from '../../lib/useLive'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../store/mapGraphs'
import { toast } from '../../store/toasts'
import type { StudioNewEntries, StudioNewSource } from '../studio/studioTypes'
import { VectorField } from '../ui'
import { pickMapPicture } from './addImageLayer'
import { MapRecipeThumb } from './generator/RecipeGallery'

export const MAP_CELL = 32

let pendingGeneratorForMapId: string | null = null

export function requestOpenGeneratorForMap(mapId: string): void {
  pendingGeneratorForMapId = mapId
}

export function consumeOpenGeneratorForMap(mapId: string): boolean {
  if (pendingGeneratorForMapId !== mapId) return false
  pendingGeneratorForMapId = null
  return true
}

export function copyMapRecipe(r: MapRecipeDef): void {
  const text =
    r.source ??
    formatMapRecipeDsl(r.graph, mapNodeRegistry, {
      meta: { id: r.id, name: r.name, category: r.category, description: r.description, tags: [...(r.tags ?? [])] }
    })
  void navigator.clipboard
    .writeText(text)
    .then(() => toast.success('Copied .maprecipe', `"${r.name}" copied to clipboard`))
    .catch(failed('Could not copy .maprecipe'))
}

/** Saved map graphs first, then every registered `.maprecipe`. */
export function useMapRecipes(): MapRecipeDef[] {
  useEffect(ensureMapGraphStoreLoaded, [])
  const savedGraphs = useMapGraphStore((s) => s.graphs)
  const registered = useExtensions(mapRecipeRegistry)
  return useMemo(() => {
    const saved: MapRecipeDef[] = savedGraphs.map((g) => ({
      id: g.id,
      name: g.name,
      category: 'Saved',
      description: 'Saved custom procedural map graph.',
      tags: g.tags,
      order: -10,
      graph: g
    }))
    const builtins = [...registered].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name))
    return [...saved, ...builtins]
  }, [savedGraphs, registered])
}

export interface MapNewOptions {
  open: (map: MapData) => void
  onInspect?: (recipe: MapRecipeDef) => void
}

function useMapEntries(opts: MapNewOptions): StudioNewEntries {
  const maps = useLive<MapMeta[]>(() => engine('maps.list'), 'maps.changed', []) ?? []
  const recipes = useMapRecipes()
  const [size, setSize] = useState<[number, number]>([200, 200])

  const createGrid = async () => {
    const cols = Math.max(16, Math.round(size[0]))
    const rows = Math.max(16, Math.round(size[1]))
    const ground: TileLayerData = {
      id: crypto.randomUUID(),
      kind: 'tiles',
      name: 'Ground',
      visible: true,
      opacity: 1,
      offset: { x: 0, y: 0 },
      zoom: ANY_ZOOM,
      columns: cols,
      rows,
      tiles: new Array<number>(cols * rows).fill(0)
    }
    const created = await engine('maps.create', {
      name: `Blank Map ${maps.length + 1}`,
      init: { size: { w: cols * MAP_CELL, h: rows * MAP_CELL }, tile: { w: MAP_CELL, h: MAP_CELL }, layers: [ground] }
    })
    opts.open(created)
  }

  const createArtwork = async () => {
    const picked = await pickMapPicture('map artwork (ship deck, tavern, continent)')
    if (!picked) return
    const stem = picked.asset.name.replace(/\.[^.]+$/, '') || `Artwork Map ${maps.length + 1}`
    const layer: ImageLayerData = {
      id: crypto.randomUUID(),
      kind: 'image',
      name: stem,
      visible: true,
      opacity: 1,
      offset: { x: 0, y: 0 },
      zoom: ANY_ZOOM,
      image: picked.asset.id,
      size: { w: picked.size.w, h: picked.size.h },
      scale: 1,
      rotation: 0
    }
    const created = await engine('maps.create', {
      name: stem,
      init: { size: { w: picked.size.w, h: picked.size.h }, tile: { w: MAP_CELL, h: MAP_CELL }, layers: [layer] }
    })
    toast.info('Created Artwork Map', `${stem} (${picked.size.w}×${picked.size.h}px)`)
    opts.open(created)
  }

  const createFromRecipe = async (recipe: MapRecipeDef) => {
    const created = await engine('maps.create', {
      name: recipe.name,
      init: {
        size: { w: size[0] * MAP_CELL, h: size[1] * MAP_CELL },
        tile: { w: MAP_CELL, h: MAP_CELL },
        ...(recipe.tags?.length ? { tags: [...recipe.tags] } : {}),
        generator: { ...structuredClone(recipe.graph), width: size[0], height: size[1] }
      }
    })
    requestOpenGeneratorForMap(created.id)
    opts.open(created)
  }

  return {
    starts: [
      { id: 'blank-grid', name: 'Blank Tile Grid', description: 'Paintable canvas for tilesets and Wang brushes.', icon: <Grid className="h-4 w-4" />, badge: `${size[0]}×${size[1]}`, create: createGrid },
      { id: 'artwork', name: 'Painted Artwork', description: 'A picture to paint walls, props and triggers on.', icon: <ImagePlus className="h-4 w-4" />, badge: 'Art', create: createArtwork }
    ],
    recipes: recipes.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      category: r.category,
      tags: r.tags ?? [],
      thumb: () => <MapRecipeThumb recipe={r} className="h-full w-full" />
    })),
    options: <VectorField dense labels={['W', 'H']} min={16} max={512} step={8} value={size} onChange={setSize} className="w-44" />,
    create: (id) => {
      const recipe = recipes.find((r) => r.id === id)
      return recipe ? createFromRecipe(recipe) : undefined
    },
    recipeMenu: (r) => {
      const recipe = recipes.find((x) => x.id === r.id)
      if (!recipe) return []
      return [
        ...(opts.onInspect ? [{ label: 'Inspect graph (no copy)', icon: <Eye className="h-3.5 w-3.5" />, onSelect: () => opts.onInspect?.(recipe) }] : []),
        { label: 'Copy .maprecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyMapRecipe(recipe) }
      ]
    }
  }
}

/** The Map studio's New: Blank Tile Grid, Painted Artwork, then every map recipe. */
export function mapNewSource(opts: MapNewOptions): StudioNewSource {
  return { id: 'map', label: 'Maps', icon: <MapIcon className="h-4.5 w-4.5" />, useEntries: () => useMapEntries(opts) }
}
