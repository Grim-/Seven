import { useEffect, useMemo, useState } from 'react'
import {
  Copy,
  FileUp,
  Grid,
  ImagePlus,
  Map as MapIcon,
  Search,
  Sparkles,
  Trash2,
  Upload
} from 'lucide-react'
import { ANY_ZOOM, type ImageLayerData, type MapMeta, type TileLayerData } from '@shared/maps'
import { formatMapRecipeDsl } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { mapRecipeRegistry, type MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import { generateSubdivision } from '@shared/game/subdivision'
import { anchorSpawners, graphResultTiles, terrainTilesetFor, writeGeneratedMap } from '@shared/mapGen/writeMap'
import '@shared/mapGen'
import type { LibrarySection } from '@shared/types'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useExtensions } from '../../lib/useExtensions'
import { useLive } from '../../lib/useLive'
import { useApp } from '../../store/app'
import { useData, type DataSelection } from '../../store/data'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../store/mapGraphs'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { Input, SearchBar, VectorField, confirmDelete, openMenu } from '../ui'
import { pickMapPicture } from './addImageLayer'
import { MapImporter } from './MapImporter'
import { MapThumb } from './MapSurfaces'
import { MapRecipeThumb } from './generator/RecipeGallery'
import { MapGeneratorSlateBody, type ExtendedGenerateConfig } from './MapGeneratorSlateBody'

const CELL = 32

let pendingGeneratorForMapId: string | null = null

export function requestOpenGeneratorForMap(mapId: string): void {
  pendingGeneratorForMapId = mapId
}

export function consumeOpenGeneratorForMap(mapId: string): boolean {
  if (pendingGeneratorForMapId !== mapId) return false
  pendingGeneratorForMapId = null
  return true
}

type MapHomeTab = 'maps' | 'recipes'

/**
 * Visual Map Studio Landing & Creation Flow (`home` screen for the `map` kind).
 * Shares the exact same two-tab studio skeleton as `StoryboardHome`:
 * - **Blueprint Maps** (Emerald) — Painted artwork, blank grids, Tiled import, and Your Maps gallery.
 * - **Map Recipes (`.maprecipe`)** (Amber) — Live gallery of every registered procedural `.maprecipe` (built-in, saved, and Module recipes).
 */
export function MapHome({
  select
}: {
  section: LibrarySection
  selected: DataSelection
  select: (s: DataSelection | null) => void
}) {
  const maps = useLive<MapMeta[]>(() => engine('maps.list').catch(() => []), 'maps.changed', []) ?? []
  useEffect(ensureMapGraphStoreLoaded, [])
  const savedGraphs = useMapGraphStore((s) => s.graphs)
  const registeredRecipes = useExtensions(mapRecipeRegistry)

  const [activeTab, setActiveTab] = useState<MapHomeTab>('maps')
  const [newName, setNewName] = useState('')
  const [size, setSize] = useState<[number, number]>([200, 200])
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState('')
  const [recipeCategory, setRecipeCategory] = useState<string>('All')
  const [importOpen, setImportOpen] = useState(false)
  const [previewRecipe, setPreviewRecipe] = useState<MapRecipeDef | null>(null)

  const allRecipes = useMemo<MapRecipeDef[]>(() => {
    const custom: MapRecipeDef[] = savedGraphs.map((g) => ({
      id: g.id,
      name: g.name,
      category: 'Saved',
      description: 'Saved custom procedural map graph.',
      order: -10,
      graph: g
    }))
    const builtins = [...registeredRecipes].sort(
      (a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name)
    )
    return [...custom, ...builtins]
  }, [savedGraphs, registeredRecipes])

  const recipeCategories = useMemo(() => {
    const cats = new Set<string>()
    for (const r of allRecipes) {
      if (r.category) cats.add(r.category)
    }
    return ['All', ...cats]
  }, [allRecipes])

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allRecipes.filter((r) => {
      if (recipeCategory !== 'All' && r.category !== recipeCategory) return false
      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      )
    })
  }, [allRecipes, recipeCategory, search])

  const filteredMaps = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sorted = [...maps].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    return q ? sorted.filter((m) => m.name.toLowerCase().includes(q)) : sorted
  }, [maps, search])

  const resolveName = (fallback: string) => newName.trim() || fallback

  const createProcedural = async (recipe?: MapRecipeDef) => {
    if (creating) return
    setCreating(true)
    try {
      const baseRecipe = recipe ?? allRecipes[0]
      const name = resolveName(baseRecipe ? baseRecipe.name : `Map ${maps.length + 1}`)
      const gen = baseRecipe
        ? {
            ...structuredClone(baseRecipe.graph),
            width: size[0],
            height: size[1]
          }
        : undefined
      const created = await engine('maps.create', {
        name,
        init: {
          size: { w: size[0] * CELL, h: size[1] * CELL },
          tile: { w: CELL, h: CELL },
          ...(gen ? { generator: gen } : {})
        }
      })
      requestOpenGeneratorForMap(created.id)
      setNewName('')
      select({ kind: 'map', id: created.id })
    } catch (err) {
      failed('Could not create procedural map')(err)
    } finally {
      setCreating(false)
    }
  }

  const createFromArtwork = async () => {
    if (creating) return
    const picked = await pickMapPicture('map artwork (ship deck, tavern, continent)')
    if (!picked) return
    setCreating(true)
    try {
      const stem = picked.asset.name.replace(/\.[^.]+$/, '') || `Artwork Map ${maps.length + 1}`
      const name = resolveName(stem)
      const imgLayer: ImageLayerData = {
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
        name,
        init: {
          size: { w: picked.size.w, h: picked.size.h },
          tile: { w: CELL, h: CELL },
          layers: [imgLayer]
        }
      })
      setNewName('')
      select({ kind: 'map', id: created.id })
      toast.info('Created Artwork Map', `${name} (${picked.size.w}×${picked.size.h}px)`)
    } catch (err) {
      failed('Could not create artwork map')(err)
    } finally {
      setCreating(false)
    }
  }

  const createBlankGrid = async () => {
    if (creating) return
    setCreating(true)
    try {
      const name = resolveName(`Blank Map ${maps.length + 1}`)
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
        name,
        init: {
          size: { w: cols * CELL, h: rows * CELL },
          tile: { w: CELL, h: CELL },
          layers: [ground]
        }
      })
      setNewName('')
      select({ kind: 'map', id: created.id })
    } catch (err) {
      failed('Could not create blank map')(err)
    } finally {
      setCreating(false)
    }
  }

  const copyMapRecipe = (r: MapRecipeDef) => {
    const text = r.source ?? formatMapRecipeDsl(r.graph, mapNodeRegistry, {
      meta: { id: r.id, name: r.name, category: r.category, description: r.description }
    })
    void navigator.clipboard
      .writeText(text)
      .then(() => toast.success('Copied .maprecipe', `"${r.name}" copied to clipboard`))
      .catch(failed('Could not copy .maprecipe'))
  }

  const removeMap = (m: MapMeta) =>
    confirmDelete(`Delete "${m.name}"?`, 'This permanently removes the map blueprint.', async () => {
      await engine('maps.remove', { id: m.id }).catch(failed(`Could not delete "${m.name}"`))
    })

  const isRecipes = activeTab === 'recipes'

  const createFromGenerated = async (cfg: ExtendedGenerateConfig, fallbackName: string) => {
    if (creating) return
    setCreating(true)
    try {
      const prebuilt = cfg.prebuilt
      const w = prebuilt?.map.width ?? cfg.graph?.width ?? cfg.width ?? size[0]
      const h = prebuilt?.map.height ?? cfg.graph?.height ?? cfg.height ?? size[1]
      const name = resolveName(cfg.graph?.name || fallbackName)
      const created = await engine('maps.create', {
        name,
        init: {
          size: { w: w * CELL, h: h * CELL },
          tile: { w: CELL, h: CELL },
          ...(cfg.graph ? { generator: cfg.graph } : {})
        }
      })
      if (prebuilt) {
        const outNode = cfg.graph?.nodes.find((n) => n.kind === 'map_output')
        const recipeTilesetId = (outNode?.params.tilesetAssetId as string | undefined) || null
        const overrideAssetId = recipeTilesetId ?? useApp.getState().settings?.defaultTilesetAssetId ?? null
        const bundled = await engine('maps.ensureDefaultTileset', { overrideAssetId })
        if (bundled) useData.getState().onAsset(bundled.asset.id, bundled.asset)
        const written = writeGeneratedMap(created, {
          label: 'Graph',
          map: prebuilt.map,
          tiles: graphResultTiles(prebuilt),
          tileset: terrainTilesetFor(created, bundled),
          spawners: prebuilt.anchors ? anchorSpawners(prebuilt) : [],
          generator: cfg.graph
        })
        const withSub = {
          ...written.map,
          subdivision: generateSubdivision(written.map, written.map.subdivision?.parameters.spacing)
        }
        await engine('maps.save', { map: withSub })
      } else if (cfg.graph?.id) {
        await engine('mapGraphs.applyToMap', {
          graphId: cfg.graph.id,
          target: { kind: 'blueprint', map: created.id },
          width: w,
          height: h,
          seed: cfg.graph.seed
        }).catch(noteFailure('maps', 'Could not apply generated map graph'))
      }
      setPreviewRecipe(null)
      setNewName('')
      select({ kind: 'map', id: created.id })
      toast.success('Map Created', `Created "${created.name}"`)
    } catch (err) {
      failed('Could not create map from recipe')(err)
    } finally {
      setCreating(false)
    }
  }

  if (previewRecipe) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
        <MapGeneratorSlateBody
          key={previewRecipe.id}
          initialRecipeId={previewRecipe.id}
          initialGraph={previewRecipe.graph}
          applyLabel="Create Map"
          onGenerate={(cfg) => createFromGenerated(cfg, previewRecipe.name)}
          onArmStamp={() => {
            toast.info('Open a Map to Stamp', 'Click Create Map to save this graph into a new map first.')
          }}
          onClose={() => setPreviewRecipe(null)}
        />
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-5 font-ui text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Top-Level Tab Switcher — Blueprint Maps (Emerald) vs Map Recipes (Amber) */}
        <div role="tablist" aria-label="Map studio sections" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            role="tab"
            aria-selected={!isRecipes}
            onClick={() => {
              setActiveTab('maps')
              setSearch('')
            }}
            className={cn(
              'flex items-center justify-between gap-3 border border-t-2 px-4 py-3 text-left transition-colors cursor-pointer',
              !isRecipes
                ? 'border-ok border-t-ok bg-ok/12 text-ink'
                : 'border-line/50 border-t-ok/40 tone-panel-70 text-dim hover:border-ok/60 hover:text-ink'
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center border',
                  !isRecipes ? 'border-ok bg-ok/18 text-ok' : 'border-line/50 tone-well-60 text-ok/80'
                )}
              >
                <MapIcon className="h-4.5 w-4.5" />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="font-display text-[15px] font-bold tracking-wide text-ink">Blueprint Maps</span>
                <span className="truncate text-[11px] text-dim">Painted artwork, blank tile grids, Tiled imports &amp; saved maps</span>
              </div>
            </div>
            <span
              className={cn(
                'shrink-0 border px-2 py-0.5 font-data text-[11px] font-bold',
                !isRecipes ? 'border-ok/60 bg-ok/15 text-ok' : 'border-line/50 tone-well-60 text-dim'
              )}
            >
              {maps.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isRecipes}
            onClick={() => {
              setActiveTab('recipes')
              setSearch('')
            }}
            className={cn(
              'flex items-center justify-between gap-3 border border-t-2 px-4 py-3 text-left transition-colors cursor-pointer',
              isRecipes
                ? 'border-accent border-t-accent bg-accent/12 text-ink'
                : 'border-line/50 border-t-accent/40 tone-panel-70 text-dim hover:border-accent/60 hover:text-ink'
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center border',
                  isRecipes ? 'border-accent bg-accent/18 text-accent' : 'border-line/50 tone-well-60 text-accent/80'
                )}
              >
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="font-display text-[15px] font-bold tracking-wide text-ink">Procedural Map Recipes</span>
                <span className="truncate text-[11px] text-dim">Node-graph worlds, islands, dungeons &amp; custom `.maprecipe` presets</span>
              </div>
            </div>
            <span
              className={cn(
                'shrink-0 border px-2 py-0.5 font-data text-[11px] font-bold',
                isRecipes ? 'border-accent/60 bg-accent/15 text-accent' : 'border-line/50 tone-well-60 text-dim'
              )}
            >
              {allRecipes.length}
            </span>
          </button>
        </div>

        {/* Dedicated Creation Header */}
        <section
          className={cn(
            'flex flex-col gap-3 border border-l-2 tone-panel-85 p-4',
            isRecipes ? 'border-accent/40 border-l-accent' : 'border-ok/40 border-l-ok'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {isRecipes ? <Sparkles className="h-4 w-4 text-accent" /> : <MapIcon className="h-4 w-4 text-ok" />}
              <h2 className="font-display text-[13.5px] font-bold text-ink">
                {isRecipes ? 'Generate from Map Recipe' : 'New Blueprint Map'}
              </h2>
              {isRecipes && <span className="font-data text-[10px] text-faint">.maprecipe</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Map name (optional)…"
                className="h-7 w-48 text-[11.5px]"
              />
              <VectorField
                dense
                labels={['W', 'H']}
                min={16}
                max={512}
                step={8}
                value={size}
                onChange={setSize}
                className="w-44"
              />
            </div>
          </div>

          {!isRecipes ? (
            /* Blueprint Map Creation Paths */
            <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                disabled={creating}
                onClick={() => void createBlankGrid()}
                className="group flex flex-col gap-2 border border-ok/45 bg-ok/8 p-3 text-left transition-colors hover:border-ok hover:bg-ok/14 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Grid className="h-4.5 w-4.5 text-ok" />
                  <span className="border border-ok/35 px-1.5 py-0.5 font-data text-[9px] font-bold text-ok">
                    {size[0]}×{size[1]}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-[13px] font-bold text-ink">Blank Tile Grid</span>
                  <span className="text-[10.5px] leading-snug text-dim">
                    Clean paintable canvas ready for tilesets, Wang brushes, and Sprite Studio sheets.
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={creating}
                onClick={() => void createFromArtwork()}
                className="group flex flex-col gap-2 border border-line/55 tone-well-60 p-3 text-left transition-colors hover:border-tint-cyan hover:bg-tint-cyan/8 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <ImagePlus className="h-4.5 w-4.5 text-tint-cyan" />
                  <span className="border border-line/50 px-1.5 py-0.5 font-data text-[9px] text-dim">ART</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-[13px] font-bold text-ink">Painted Artwork</span>
                  <span className="text-[10.5px] leading-snug text-dim">
                    Drop in a ship deck, tavern, or illustrated map and paint walls, props &amp; triggers on top.
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={creating}
                onClick={() => setImportOpen(true)}
                className="group flex flex-col gap-2 border border-line/55 tone-well-60 p-3 text-left transition-colors hover:border-warn hover:bg-warn/8 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <FileUp className="h-4.5 w-4.5 text-warn" />
                  <span className="border border-line/50 px-1.5 py-0.5 font-data text-[9px] text-dim">TILED</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-[13px] font-bold text-ink">Import Tiled (.tmj)</span>
                  <span className="text-[10.5px] leading-snug text-dim">
                    Bring in an existing Tiled map with layers, tilesets, and collision intact.
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={creating}
                onClick={() =>
                  openPortableImport({
                    targetKind: 'mapgraph',
                    onImported: () => setActiveTab('recipes')
                  })
                }
                className="group flex flex-col gap-2 border border-line/55 tone-well-60 p-3 text-left transition-colors hover:border-accent hover:bg-accent/8 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Sparkles className="h-4.5 w-4.5 text-accent" />
                  <span className="border border-line/50 px-1.5 py-0.5 font-data text-[9px] text-dim">IMPORT</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-[13px] font-bold text-ink">Import .maprecipe</span>
                  <span className="text-[10.5px] leading-snug text-dim">
                    Import a procedural `.maprecipe`, JSON graph, or `.sevenpack` bundle.
                  </span>
                </div>
              </button>
            </div>
          ) : (
            /* Procedural Map Recipe Presets (ALL registered .maprecipe files + Saved + Module recipes) */
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {recipeCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setRecipeCategory(cat)}
                      className={cn(
                        'border px-2 py-0.5 font-label text-[10px] font-bold caps-8 transition-colors cursor-pointer',
                        recipeCategory === cat
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="w-56">
                  <SearchBar value={search} onChange={setSearch} placeholder="Filter recipes…" />
                </div>
              </div>

              {filteredRecipes.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-well-40 py-8 text-center">
                  <Search className="h-5 w-5 text-faint" />
                  <span className="text-[12px] text-dim">No map recipes match that filter.</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2 lg:grid-cols-3">
                  {filteredRecipes.map((r, idx) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={creating}
                      onClick={() => setPreviewRecipe(r)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        openMenu(e, r.name, [
                          {
                            label: 'Inspect Graph (No Copy)',
                            icon: <MapIcon className="h-3.5 w-3.5 text-accent" />,
                            onSelect: () => setPreviewRecipe(r)
                          },
                          {
                            label: `Create New Map (${size[0]}×${size[1]})`,
                            icon: <Sparkles className="h-3.5 w-3.5 text-ok" />,
                            onSelect: () => void createProcedural(r)
                          },
                          {
                            label: 'Copy .maprecipe',
                            icon: <Copy className="h-3.5 w-3.5" />,
                            onSelect: () => copyMapRecipe(r)
                          }
                        ])
                      }}
                      className={cn(
                        'group flex flex-col overflow-hidden border text-left transition-colors cursor-pointer',
                        idx === 0 && recipeCategory === 'All'
                          ? 'border-accent/50 bg-accent/10 hover:border-accent hover:bg-accent/16'
                          : 'border-line/55 tone-well-60 hover:border-accent/65 hover:bg-accent/8'
                      )}
                    >
                      <div className="relative h-36 w-full overflow-hidden border-b border-line/40 bg-bg">
                        <MapRecipeThumb recipe={r} className="h-full w-full" />
                        <span className="absolute left-2 top-2 border border-accent/45 tone-panel-90 px-1.5 py-0.5 font-data text-[9px] font-bold uppercase text-accent">
                          {r.category}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 p-3">
                        <span className="font-display text-[13px] font-bold text-ink">{r.name}</span>
                        <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">
                          {r.description || `Generate a ${size[0]}×${size[1]} procedural map.`}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Visual Gallery of Existing Maps (shown on Blueprint Maps tab) */}
        {!isRecipes && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-[10.5px] font-bold caps-12 text-ok">
                Your Maps ({filteredMaps.length})
              </span>
              {maps.length > 0 && (
                <div className="w-60">
                  <SearchBar value={search} onChange={setSearch} placeholder="Filter maps…" />
                </div>
              )}
            </div>

            {filteredMaps.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-well-40 py-10 text-center">
                <Search className="h-5 w-5 text-faint" />
                <span className="text-[12px] text-dim">
                  {maps.length === 0 ? 'No maps yet — create a blank grid, import artwork, or switch to Procedural Map Recipes.' : 'No maps match that search.'}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 lg:grid-cols-3">
                {filteredMaps.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => select({ kind: 'map', id: m.id })}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      openMenu(e, m.name, [
                        {
                          label: 'Open Map',
                          icon: <MapIcon className="h-3.5 w-3.5 text-ok" />,
                          onSelect: () => select({ kind: 'map', id: m.id })
                        },
                        {
                          label: 'Export…',
                          icon: <Upload className="h-3.5 w-3.5" />,
                          onSelect: () => openPortableExport({ kind: 'map', entries: [m.id] })
                        },
                        { label: '', separator: true },
                        {
                          label: 'Delete Map',
                          icon: <Trash2 className="h-3.5 w-3.5 text-alert" />,
                          danger: true,
                          onSelect: () => removeMap(m)
                        }
                      ])
                    }}
                    className={cn(
                      'group relative flex flex-col overflow-hidden border border-l-2 border-line/55 border-l-ok tone-panel-70 text-left transition-colors hover:border-ok cursor-pointer'
                    )}
                  >
                    <div className="relative h-40 w-full overflow-hidden border-b border-line/40 bg-bg">
                      <MapThumb id={m.id} />
                      <span
                        role="button"
                        tabIndex={-1}
                        title={`Delete "${m.name}"`}
                        onClick={(e) => {
                          e.stopPropagation()
                          removeMap(m)
                        }}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center border border-line/60 tone-panel-90 text-dim opacity-0 transition-opacity hover:border-alert hover:text-alert group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </span>
                      <span className="pointer-events-none absolute bottom-1.5 right-1.5 border border-line/60 tone-panel-90 px-1.5 py-0.5 font-data text-[9.5px] text-dim">
                        {Math.round(m.size.w / CELL)}×{Math.round(m.size.h / CELL)} tiles
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="truncate font-display text-[13px] font-bold text-ink group-hover:text-ok">{m.name}</span>
                      <span className="shrink-0 font-data text-[10px] text-faint">
                        {m.updatedAt ? new Date(m.updatedAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {importOpen && (
        <MapImporter
          onClose={() => setImportOpen(false)}
        />
      )}
    </div>
  )
}
