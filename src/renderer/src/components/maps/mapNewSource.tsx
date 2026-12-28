import { useEffect, useMemo, useState } from 'react'
import { Copy, Eye, Grid, ImagePlus, Map as MapIcon, Wand2 } from 'lucide-react'
import { ANY_ZOOM, type ImageLayerData, type MapData, type MapMeta } from '@shared/maps'
import { areaFrom0 } from '@shared/mapLayers/area'
import { completeMapHolding, completeMapLayer } from '@shared/mapLayers/completeMap'
import { outlineEdit } from '@shared/mapLayers'
import { MAP_SIDE_MAX, MAP_SIDE_MIN, NEW_MAP_SIDE } from '@shared/mapLayers/mapSide'
import { graphAtSize } from '@shared/mapGen/nodes/graph'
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
import { graphTileset } from './generator/graphTileset'
import { MAP_GRAPH_KINDS, recipeUseOf } from './generator/recipeUse'
import type { MapGraph } from '@shared/mapGraphs'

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
      description: g.description || `${g.nodes.length} nodes · ${g.width}×${g.height}`,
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

/** A new map with the default tileset (or its recipe's own) attached, saved, so it paints with it from the start. */
async function withDefaultTileset(map: MapData, graph?: MapGraph): Promise<MapData> {
  const tileset = await graphTileset(map, graph)
  if (!tileset) return map
  // Only the outline is written: the new map's chunks stay as created.
  const outline = await engine('maps.outline', { id: map.id })
  if (!outline) throw new Error(`The new map ${map.id} could not be read.`)
  return (await engine('maps.saveParts', { edit: outlineEdit(outline, { ...outline.map, tilesets: [...outline.map.tilesets, tileset] }) })).map
}

function useMapEntries(opts: MapNewOptions): StudioNewEntries {
  const maps = useLive<MapMeta[]>(() => engine('maps.list'), 'maps.changed', []) ?? []
  const allRecipes = useMapRecipes()
  const recipes = useMemo(() => allRecipes.filter((r) => recipeUseOf(r.graph) === 'make'), [allRecipes])
  const cards = useMemo(
    () =>
      recipes.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        category: r.category,
        tags: r.tags ?? [],
        thumb: () => <MapRecipeThumb recipe={r} className="h-full w-full" />
      })),
    [recipes]
  )
  const [size, setSize] = useState<[number, number]>([200, 200])

  const createGrid = async () => {
    const name = `Blank Map ${maps.length + 1}`
    const created = await engine('maps.create', {
      name,
      init: { tile: { w: MAP_CELL, h: MAP_CELL }, layers: [completeMapLayer(name, NEW_MAP_SIDE, NEW_MAP_SIDE)] }
    })
    opts.open(await withDefaultTileset(created))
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
      init: { tile: { w: MAP_CELL, h: MAP_CELL }, layers: [completeMapHolding(stem, areaFrom0(Math.ceil(picked.size.w / MAP_CELL), Math.ceil(picked.size.h / MAP_CELL)), [layer])] }
    })
    toast.info('Created Artwork Map', `${stem} (${picked.size.w}×${picked.size.h}px)`)
    opts.open(created)
  }

  const createFromRecipe = async (recipe: MapRecipeDef) => {
    const created = await engine('maps.create', {
      name: recipe.name,
      init: {
        tile: { w: MAP_CELL, h: MAP_CELL },
        layers: [completeMapLayer(recipe.name, size[0], size[1])],
        ...(recipe.tags?.length ? { tags: [...recipe.tags] } : {}),
        generator: graphAtSize(structuredClone(recipe.graph), { width: size[0], height: size[1] })
      }
    })
    const ready = await withDefaultTileset(created, recipe.graph)
    requestOpenGeneratorForMap(ready.id)
    opts.open(ready)
  }

  return {
    starts: [
      { id: 'blank-grid', name: 'Blank Tile Grid', description: 'Empty ground to paint, as big as you make it.', icon: <Grid className="h-4 w-4" />, create: createGrid },
      { id: 'artwork', name: 'Painted Artwork', description: 'A picture to paint walls, props and triggers on.', icon: <ImagePlus className="h-4 w-4" />, badge: 'Art', create: createArtwork }
    ],
    recipes: cards,
    options: (
      <div className="flex items-center gap-2" title="How many tiles a recipe makes">
        <span className="type-label text-[10px] text-dim">Recipe size</span>
        <VectorField dense labels={['W', 'H']} min={MAP_SIDE_MIN} max={MAP_SIDE_MAX} step={8} value={size} onChange={setSize} className="w-44" />
      </div>
    ),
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

function useMapMutatorEntries(opts: MapNewOptions): StudioNewEntries {
  const allRecipes = useMapRecipes()
  const mutators = useMemo(() => allRecipes.filter((r) => recipeUseOf(r.graph) === 'change'), [allRecipes])
  const cards = useMemo(
    () =>
      mutators.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        category: r.category,
        tags: r.tags ?? [],
        thumb: () => <MapRecipeThumb recipe={r} className="h-full w-full" />
      })),
    [mutators]
  )

  return {
    starts: [],
    recipes: cards,
    create: (id) => {
      const recipe = mutators.find((r) => r.id === id)
      if (!recipe) return
      if (opts.onInspect) {
        opts.onInspect(recipe)
      } else {
        toast.info('Open a Map to Apply', `"${recipe.name}" is a Map Mutator — open a map and apply it from the Map Generator/Mutator panel.`)
      }
    },
    recipeMenu: (r) => {
      const recipe = mutators.find((x) => x.id === r.id)
      if (!recipe) return []
      return [
        ...(opts.onInspect ? [{ label: 'Inspect mutator graph', icon: <Eye className="h-3.5 w-3.5" />, onSelect: () => opts.onInspect?.(recipe) }] : []),
        { label: 'Copy .maprecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyMapRecipe(recipe) }
      ]
    }
  }
}

/** Map Generators: Blank Tile Grid, Painted Artwork, and every graph that builds a new map from scratch. */
export function mapNewSource(opts: MapNewOptions): StudioNewSource {
  return { id: 'map', label: MAP_GRAPH_KINDS.make.plural, icon: <MapIcon className="h-4.5 w-4.5 text-accent" />, useEntries: () => useMapEntries(opts) }
}

/** Map Mutators: graphs that take an existing map (`Map In`) and modify its terrain, biomes, or layout. */
export function mapMutatorNewSource(opts: MapNewOptions): StudioNewSource {
  return { id: 'mutator', label: MAP_GRAPH_KINDS.change.plural, icon: <Wand2 className="h-4.5 w-4.5 text-tint-cyan" />, useEntries: () => useMapMutatorEntries(opts) }
}

/** Both Map Studio sources: Map Generators and Map Mutators as distinct tabs. */
export function mapStudioSources(opts: MapNewOptions): StudioNewSource[] {
  return [mapNewSource(opts), mapMutatorNewSource(opts)]
}
