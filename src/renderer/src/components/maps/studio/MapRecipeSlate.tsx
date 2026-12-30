import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Columns2, Eraser, Eye, RotateCcw, SlidersHorizontal, Sparkles, Stamp, Wand2, Workflow } from 'lucide-react'
import type { Tileset } from '@shared/maps'
import { blockingTileCodes, mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { NO_TRANSFORM, type MapTransform } from '@shared/graphTypes'
import { mapGraphResult, outputNodeOf } from '@shared/mapGen/nodes/result'
import { MAP_SIDE_MAX, MAP_SIDE_MIN } from '@shared/mapLayers/mapSide'
import { drawnTerrains } from '@shared/mapGen/writeMap'
import { pictureBlendTable } from '@shared/tilesetBlend'
import { cn } from '../../../lib/cn'
import { failed } from '../../../lib/notify'
import { useViewPlace } from '../../../lib/viewPlace'
import { noteFailure } from '../../../store/problems'
import { useExtensions } from '../../../lib/useExtensions'
import { assetUrl, useAsset } from '../../../store/data'
import { LibrarySplit, PictureLibrary, type LibraryChoice } from '../../canvasEditor/PictureGrid'
import { GraphCanvasSlate } from '../../nodeGraph'
import { AlertBox, Button, EmptyState, Popover, ScrubNumber, SeedField, SplitButton, Toggle, VectorField, type MenuItem } from '../../ui'
import { loadImageCached } from '../TilesetTileThumb'
import { useHeldGiven } from '../useHeldGiven'
import { generatedFor } from '../generator/graphTileset'
import { useMapGenPerfSettings } from '../generator/mapGenPerfSettings'
import { drawMaterialTiles } from '../generator/materials/drawMaterialTiles'
import { MapRecipeThumb } from '../generator/RecipeGallery'
import { RecipeRunner } from '../generator/RecipeRunner'
import { NO_SETTINGS, recipeGraphWith, settingsChanged, type RecipeSettings } from '../generator/recipeSettings'
import { recipeUseOf, type RecipeUse } from '../generator/recipeUse'
import { renderValueToCanvas } from '../generator/renderSignalToCanvas'
import { useMapGenRun } from '../generator/useMapGenRun'
import { ZoomablePreviewStage } from '../generator/ZoomablePreviewStage'
import { useMapRecipes } from '../mapNewSource'
import { handToTool, type AnyMapTool } from '../tools/MapTool'
import type { AnyStudioMap } from './useStudioMap'

const RECENT_LIMIT = 6

/** Sharp preview tile size scaled cleanly for zoom inspection (capped at 768px). */
const previewCellPx = (w: number, h: number) => Math.max(3, Math.min(12, Math.floor(768 / Math.max(w, h))))

/**
 * The dockable slate for running map recipes of one use: **Generate** (`make`: a new map, applied or stamped) or
 * **Mutate** (`change`: run across the map worked on, shown Before/After). Recipes are a picture library down its left;
 * the picked one's seed, size and properties fill the rest, under its live preview when that is on.
 */
export function MapRecipeSlate({
  use,
  open,
  onClose,
  studio,
  tools,
  storageKey,
  tileset,
  onCleared
}: {
  use: RecipeUse
  open: boolean
  onClose: () => void
  studio: Pick<AnyStudioMap, 'map' | 'mapLayer' | 'givenSource' | 'applyStored' | 'openGenerator' | 'makeSize' | 'setMakeSize'>
  tools?: { tools: readonly AnyMapTool[]; selectTool(id: string, opts?: object): void }
  storageKey: string
  tileset?: Tileset | null
  onCleared?: () => void
}) {
  const { map, mapLayer, givenSource, applyStored, openGenerator, makeSize, setMakeSize } = studio
  const given = useHeldGiven(givenSource)
  const isMutate = use === 'change'
  const allRecipes = useMapRecipes()
  const recipes = useMemo(() => allRecipes.filter((r) => recipeUseOf(r.graph) === use), [allRecipes, use])

  // Remembered for each use, on every map; a recipe since deleted falls back to the one shown first.
  const kept = `mapRecipes.${use}`
  const [pickedId, setPickedId] = useViewPlace<string | null>(`${kept}.picked`, null)
  const [recent, setRecent] = useViewPlace<string[]>(`${kept}.recent`, [])
  const [previewOpen, setPreviewOpen] = useViewPlace(`${kept}.preview`, false)
  const [settingsById, setSettingsById] = useViewPlace<Record<string, RecipeSettings>>(`${kept}.settings`, {})
  const [stampTransform, setStampTransform] = useViewPlace<MapTransform>(`${kept}.stamp`, NO_TRANSFORM)
  const [ignoreWater, setIgnoreWater] = useViewPlace(`${kept}.ignoreWater`, false)
  const [busy, setBusy] = useState(false)

  const picked = useMemo(
    () => (pickedId ? recipes.find((r) => r.id === pickedId) : undefined) ?? (isMutate ? undefined : recipes.find((r) => r.category === 'Overworld')) ?? recipes[0] ?? null,
    [recipes, pickedId, isMutate]
  )

  const settings = (picked && settingsById[picked.id]) ?? NO_SETTINGS
  // A recipe that makes a map makes the size set on this one.
  const makeWidth = isMutate ? undefined : makeSize?.width
  const makeHeight = isMutate ? undefined : makeSize?.height
  const configuredGraph = useMemo(
    () => (picked ? recipeGraphWith(picked.graph, settings, makeWidth && makeHeight ? { width: makeWidth, height: makeHeight } : null) : null),
    [picked, settings, makeWidth, makeHeight]
  )

  const choices = useMemo<LibraryChoice[]>(
    () =>
      recipes.map((r) => ({
        value: r.id,
        label: r.name,
        hint: r.description,
        group: r.category,
        tags: r.tags,
        picture: <MapRecipeThumb recipe={r} className="h-full w-full" />
      })),
    [recipes]
  )

  const perf = useMapGenPerfSettings()
  const canRun = !isMutate || Boolean(given)
  const showPreview = Boolean(previewOpen && picked && canRun)
  const previewGraph = open && showPreview && !busy && configuredGraph ? configuredGraph : null
  const preview = useMapGenRun(previewGraph, {
    ...(isMutate && given ? { givenMap: given } : {}),
    maxSide: perf.draftMaxSide,
    subject: map.id
  })
  const { stop: stopPreview } = preview
  useEffect(() => {
    if (!open || !showPreview) stopPreview()
  }, [open, showPreview, stopPreview])

  const previewResult = useMemo(
    () => (configuredGraph && preview.run ? mapGraphResult(configuredGraph, preview.run) : null),
    [configuredGraph, preview.run]
  )
  const previewIssue = useMemo(
    () => (preview.run ? [...preview.run.nodes.values()].flatMap((r) => r.issues)[0] : undefined),
    [preview.run]
  )

  const beforeCanvasRef = useRef<HTMLCanvasElement>(null)
  const afterCanvasRef = useRef<HTMLCanvasElement>(null)
  const materials = useExtensions(mapGenMaterialRegistry)
  const blockingMaterials = useMemo(() => blockingTileCodes(materials), [materials])
  const effectiveTileset = tileset ?? map.tilesets[0] ?? null
  const tilesetAsset = useAsset(effectiveTileset?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''
  const outputNode = configuredGraph ? outputNodeOf(configuredGraph) : undefined
  const wangTerrains = outputNode?.params.terrains as Record<string, string> | undefined
  const goBetween = outputNode?.params.goBetween === true
  const terrainOf = useMemo(() => drawnTerrains(materials, tilesetAsset?.atlas, wangTerrains), [materials, tilesetAsset?.atlas, wangTerrains])
  const blendTableOf = useMemo(() => pictureBlendTable(tilesetAsset?.atlas), [tilesetAsset?.atlas])

  // Draw Before (the map worked on, for Mutate)
  useEffect(() => {
    const canvas = beforeCanvasRef.current
    if (!canvas || !showPreview || !isMutate || !given) return
    let alive = true
    let release: (() => void) | null = null
    void given.reader
      .read({ column: 0, row: 0, columns: given.width, rows: given.height })
      .then((val) => {
        if (!alive || val.kind !== 'map') return
        renderValueToCanvas(canvas, val, null, 512)
        if (!val.map.tiles.some((c) => c !== 0) || !effectiveTileset || !tilesetUrl) return
        release = loadImageCached(tilesetUrl, (img) => {
          if (!alive) return
          drawMaterialTiles(canvas, val.map, effectiveTileset, img, blendTableOf, terrainOf, blockingMaterials, goBetween, previewCellPx(val.map.width, val.map.height))
        })
      })
      .catch(noteFailure('maps', 'Could not draw Before preview'))
    return () => {
      alive = false
      release?.()
    }
  }, [showPreview, isMutate, given, effectiveTileset, tilesetUrl, blendTableOf, terrainOf, blockingMaterials, goBetween])

  // Draw After / Generated preview
  useEffect(() => {
    const canvas = afterCanvasRef.current
    if (!canvas || !showPreview || !previewResult) return
    const previewMap = previewResult.map
    renderValueToCanvas(canvas, { kind: 'map', map: previewMap }, null, 512)
    if (!previewMap.tiles.some((c) => c !== 0) || !effectiveTileset || !tilesetUrl) return
    let alive = true
    const release = loadImageCached(tilesetUrl, (img) => {
      if (!alive) return
      drawMaterialTiles(canvas, previewMap, effectiveTileset, img, blendTableOf, terrainOf, blockingMaterials, goBetween, previewCellPx(previewMap.width, previewMap.height))
    })
    return () => {
      alive = false
      release()
    }
  }, [showPreview, previewResult, effectiveTileset, tilesetUrl, blendTableOf, terrainOf, blockingMaterials, goBetween])

  const pickRecipe = (id: string) => {
    setPickedId(id)
    setRecent([id, ...recent.filter((r) => r !== id)].slice(0, RECENT_LIMIT))
  }

  const updateSettings = (next: RecipeSettings) => {
    if (!picked) return
    setSettingsById({ ...settingsById, [picked.id]: next })
  }

  const editGraph = () => openGenerator(configuredGraph ?? undefined)

  const handleApply = async (clear = false) => {
    if (!picked || !configuredGraph || busy || !canRun) return
    stopPreview()
    setBusy(true)
    try {
      const made = await generatedFor(map, { graph: configuredGraph })
      const label = isMutate ? `Mutate: ${picked.name}` : `${clear ? 'Apply and clear' : 'Apply'} ${picked.name}`
      await applyStored({
        graph: made.graph,
        ...(mapLayer ? { into: mapLayer.id } : {}),
        ...(clear ? { clear: true } : {}),
        label,
        ...(made.tileset ? { tileset: made.tileset } : {})
      })
      if (clear) onCleared?.()
    } catch (err) {
      failed(`Could not apply "${picked.name}"`)(err)
    } finally {
      setBusy(false)
    }
  }

  const handleStamp = async () => {
    if (!picked || !configuredGraph || !tools || busy) return
    stopPreview()
    setBusy(true)
    try {
      const made = await generatedFor(map, { graph: configuredGraph })
      const handed = handToTool(tools, (tool) => {
        const base = tool.takeGenerated(made)
        return base ? { ...base, ...stampTransform, ignoreWater } : null
      })
      if (!handed) throw new Error('No tool places generated maps.')
      // The size stays as it is while stamps grow the map.
      if (makeSize) setMakeSize(makeSize)
    } catch (err) {
      failed(`Could not arm stamp "${picked.name}"`)(err)
    } finally {
      setBusy(false)
    }
  }

  const transformActive = stampTransform.scale !== 1 || stampTransform.turns !== 0 || stampTransform.flip

  const applyItems: MenuItem[] = [
    {
      label: busy ? 'Applying…' : 'Apply',
      icon: <Sparkles className="h-3.5 w-3.5" />,
      hint: 'Put it on the map, keeping what is already there',
      onSelect: () => void handleApply(false)
    },
    {
      label: 'Apply and clear',
      icon: <Eraser className="h-3.5 w-3.5" />,
      hint: 'Put it on this map layer with everything else on the layer cleared',
      onSelect: () => void handleApply(true)
    },
    ...(tools && configuredGraph
      ? [
          {
            label: `Stamp ${configuredGraph.width}×${configuredGraph.height}`,
            icon: <Stamp className="h-3.5 w-3.5" />,
            hint: 'Click the map to stamp · Q/E turn · F mirror · right-click lets go',
            onSelect: () => void handleStamp()
          }
        ]
      : [])
  ]

  const properties = picked && configuredGraph && (
    <RecipeRunner compact recipe={picked} settings={settings} onChange={updateSettings} onEditGraph={editGraph} />
  )

  return (
    <GraphCanvasSlate
      open={open}
      storageKey={storageKey}
      defaultDock="right"
      title={isMutate ? 'Mutate' : 'Generate'}
      shortTitle={isMutate ? 'Mutate' : 'Generate'}
      tag={isMutate ? 'MUTATE' : 'GENERATE'}
      defaultWidth={720}
      defaultHeight={620}
      minWidth={540}
      anchor="right"
      zIndex={47}
      onClose={onClose}
    >
      {recipes.length === 0 ? (
        <div className="flex h-full items-center justify-center p-4">
          <EmptyState title={isMutate ? 'No Map Mutators' : 'No Map Generators'}>
            {isMutate ? 'Create or import a Map Mutator in the graph editor.' : 'Create or import a Map Generator in the graph editor.'}
          </EmptyState>
        </div>
      ) : (
        <LibrarySplit library={<PictureLibrary fill choices={choices} value={picked?.id ?? null} recent={recent} onPick={pickRecipe} />}>
            {/* The picked recipe: name, seed, size, and what to do with it */}
            {picked && (
              <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line/45 tone-panel-80 px-2.5 py-1.5">
                <div className="flex min-w-0 flex-1 flex-col" title={picked.description}>
                  <span className="truncate text-[12.5px] font-semibold text-ink">{picked.name}</span>
                  <span className="font-label text-[9px] caps-8 text-faint">{picked.category}</span>
                </div>
                <div className="flex items-center gap-1" title="Seed">
                  <span className="font-label text-[9px] caps-8 text-faint">Seed</span>
                  <div className="w-32">
                    <SeedField value={settings.seed ?? String(picked.graph.seed ?? '')} onChange={(seed) => updateSettings({ ...settings, seed })} />
                  </div>
                </div>
                {!isMutate && configuredGraph && (
                  <div className="flex items-center gap-1" title="Size in tiles (W × H), the same for every recipe on this map layer">
                    <span className="font-label text-[9px] caps-8 text-faint">Size</span>
                    <div className="w-44">
                      <VectorField
                        dense
                        proportional
                        commitOnRelease
                        labels={['W', 'H']}
                        min={MAP_SIDE_MIN}
                        max={MAP_SIDE_MAX}
                        step={8}
                        value={[configuredGraph.width, configuredGraph.height]}
                        onChange={([width, height]) => setMakeSize({ width, height })}
                      />
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw className="h-3 w-3" />}
                    disabled={!settingsChanged(settings)}
                    onClick={() => updateSettings(NO_SETTINGS)}
                    title="Reset properties to defaults"
                  />
                  {canRun && (
                    <Button
                      size="sm"
                      variant={previewOpen ? 'secondary' : 'ghost'}
                      icon={isMutate ? <Columns2 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      onClick={() => setPreviewOpen(!previewOpen)}
                      title={isMutate ? 'Before / after preview' : 'Live preview'}
                    >
                      Preview
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" icon={<Workflow className="h-3 w-3" />} onClick={editGraph} title="Edit this recipe's graph in the graph editor, with these settings" />
                </div>
              </div>
            )}

            {isMutate && !given && (
              <div className="shrink-0 p-2">
                <AlertBox className="flex items-center gap-1.5 text-[11px]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>This map has no terrain to change yet. Generate one first.</span>
                </AlertBox>
              </div>
            )}

            {showPreview ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex min-h-[180px] flex-[3] flex-col border-b border-line/45">
                  <ZoomablePreviewStage
                    afterCanvasRef={afterCanvasRef}
                    beforeCanvasRef={isMutate ? beforeCanvasRef : undefined}
                    compare={isMutate}
                    running={preview.running}
                    stale={preview.stale}
                    issue={previewIssue}
                    onStop={stopPreview}
                    onRun={preview.runNow}
                  />
                </div>
                <div className="flex min-h-0 flex-[2] flex-col">{properties}</div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">{properties}</div>
            )}

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line/50 tone-panel-90 px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                {!isMutate && tools && (
                  <>
                    <Toggle checked={ignoreWater} onChange={setIgnoreWater} label="Ignore water" />
                    <Popover
                      side="top"
                      align="start"
                      title="Stamp transform"
                      className="w-60 p-2.5"
                      trigger={
                        <span
                          className={cn(
                            'inline-flex h-6 cursor-pointer items-center gap-1 border px-1.5 font-label text-[9.5px] caps-6',
                            transformActive ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                          )}
                          title="Stamp scale, rotation (Q/E), and mirror (F)"
                        >
                          <SlidersHorizontal className="h-2.5 w-2.5" />
                          Transform
                        </span>
                      }
                    >
                      {() => (
                        <div className="flex flex-col gap-2">
                          <ScrubNumber
                            label="Scale"
                            unit="×"
                            value={stampTransform.scale}
                            min={0.25}
                            max={4}
                            step={0.25}
                            defaultValue={1}
                            onChange={(scale) => setStampTransform({ ...stampTransform, scale })}
                          />
                          <ScrubNumber
                            label="Turn (Q/E)"
                            unit="°"
                            value={stampTransform.turns * 90}
                            min={0}
                            max={270}
                            step={90}
                            defaultValue={0}
                            onChange={(deg) => setStampTransform({ ...stampTransform, turns: Math.round(deg / 90) % 4 })}
                          />
                          <Toggle checked={stampTransform.flip} onChange={(flip) => setStampTransform({ ...stampTransform, flip })} label="Mirror (F)" />
                        </div>
                      )}
                    </Popover>
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isMutate ? (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Wand2 className="h-3.5 w-3.5" />}
                    disabled={!picked || !given || busy}
                    onClick={() => void handleApply(false)}
                    title={picked ? `Run "${picked.name}" across "${map.name}"` : 'Pick a Map Mutator first'}
                  >
                    {busy ? 'Applying…' : 'Apply'}
                  </Button>
                ) : (
                  <SplitButton title="Put it on the map" disabled={!picked || busy} items={applyItems} />
                )}
              </div>
            </div>
        </LibrarySplit>
      )}
    </GraphCanvasSlate>
  )
}
