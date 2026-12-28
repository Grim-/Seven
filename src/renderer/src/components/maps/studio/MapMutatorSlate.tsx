import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { AlertTriangle, ChevronDown, ChevronUp, Columns2, Layers, Play, RotateCcw, Sparkles, Square, Wand2 } from 'lucide-react'
import type { Tileset } from '@shared/maps'
import { blockingTileCodes, mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { propertyInputs } from '@shared/graphTypes'
import { mapGraphResult, outputNodeOf } from '@shared/mapGen/nodes/result'
import { drawnTerrains } from '@shared/mapGen/writeMap'
import { pictureBlendTable } from '@shared/tilesetBlend'
import { cn } from '../../../lib/cn'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { useExtensions } from '../../../lib/useExtensions'
import { assetUrl, useAsset } from '../../../store/data'
import { toast } from '../../../store/toasts'
import { GraphCanvasSlate } from '../../nodeGraph'
import { hasPortEditor } from '../../nodeGraph/portEditors'
import { AlertBox, Button, EmptyState, SearchBar, SeedField } from '../../ui'
import { StudioWork } from '../../work/StudioWork'
import { loadImageCached } from '../TilesetTileThumb'
import { generatedFor } from '../generator/graphTileset'
import { useMapGenPerfSettings } from '../generator/mapGenPerfSettings'
import { drawMaterialTiles } from '../generator/materials/drawMaterialTiles'
import { RecipeRunner } from '../generator/RecipeRunner'
import { NO_SETTINGS, recipeGraphWith, settingsChanged, type RecipeSettings } from '../generator/recipeSettings'
import { recipeUseOf } from '../generator/recipeUse'
import { renderValueToCanvas } from '../generator/renderSignalToCanvas'
import { useMapGenRun } from '../generator/useMapGenRun'
import { useMapRecipes } from '../mapNewSource'
import type { AnyStudioMap } from './useStudioMap'

const RECENT_LIMIT = 6

/**
 * Shared dockable slate for running Map Mutators (`Map In` graphs) directly against the currently open map
 * in either Map Studio or World Studio:
 * - Compact active mutator bar with full readable name, description, inline seed, reset, and collapsible searchable picker.
 * - Toggleable Before/After split-divider preview (runs preview only when open, never wedged mid-scroll).
 * - Scalable dense 2-column collapsible property grid (`RecipeRunner compact`) with property search & Changed filter.
 */
export function MapMutatorSlate({
  studio,
  storageKey,
  tileset,
  review = false
}: {
  studio: Pick<AnyStudioMap, 'map' | 'mapLayer' | 'given' | 'mutatorOpen' | 'setMutatorOpen' | 'applyStored' | 'openGenerator'>
  storageKey: string
  tileset?: Tileset | null
  review?: boolean
}) {
  const { map, mapLayer, given, mutatorOpen, setMutatorOpen, applyStored, openGenerator } = studio
  const allRecipes = useMapRecipes()
  const mutators = useMemo(() => allRecipes.filter((r) => recipeUseOf(r.graph) === 'change'), [allRecipes])
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [recent, setRecent] = useState<string[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQuery, setPickerQuery] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [splitPct, setSplitPct] = useState(50)
  const [settingsById, setSettingsById] = useState<Record<string, RecipeSettings>>({})
  const [busy, setBusy] = useState(false)

  const picked = useMemo(
    () => (pickedId ? mutators.find((m) => m.id === pickedId) ?? null : mutators[0] ?? null),
    [mutators, pickedId]
  )
  const settings = (picked && settingsById[picked.id]) ?? NO_SETTINGS
  const configuredGraph = useMemo(() => (picked ? recipeGraphWith(picked.graph, settings) : null), [picked, settings])

  const filteredMutators = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase()
    const recentOrder = new Map(recent.map((id, i) => [id, i]))
    const list = mutators.filter((m) => {
      if (!q) return true
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.tags ?? []).some((t) => t.toLowerCase().includes(q))
      )
    })
    return list.sort((a, b) => {
      const ra = recentOrder.get(a.id) ?? 999
      const rb = recentOrder.get(b.id) ?? 999
      return ra !== rb ? ra - rb : a.name.localeCompare(b.name)
    })
  }, [mutators, pickerQuery, recent])

  const perf = useMapGenPerfSettings()
  const preview = useMapGenRun(mutatorOpen && previewOpen && !busy && given && configuredGraph ? configuredGraph : null, {
    ...(given ? { givenMap: given } : {}),
    maxSide: perf.draftMaxSide,
    subject: map.id
  })
  const { stop: stopPreview } = preview
  useEffect(() => {
    if (!mutatorOpen || !previewOpen) stopPreview()
  }, [mutatorOpen, previewOpen, stopPreview])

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
  const compareBoxRef = useRef<HTMLDivElement>(null)
  const materials = useExtensions(mapGenMaterialRegistry)
  const blockingMaterials = useMemo(() => blockingTileCodes(materials), [materials])
  const effectiveTileset = tileset ?? map.tilesets[0] ?? null
  const tilesetAsset = useAsset(effectiveTileset?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''
  const outputNode = configuredGraph ? outputNodeOf(configuredGraph) : undefined
  const wangTerrains = outputNode?.params.terrains as Record<string, string> | undefined
  const goBetween = outputNode?.params.goBetween !== false
  const terrainOf = useMemo(() => drawnTerrains(materials, tilesetAsset?.atlas, wangTerrains), [materials, tilesetAsset?.atlas, wangTerrains])
  const blendTableOf = useMemo(() => pictureBlendTable(tilesetAsset?.atlas), [tilesetAsset?.atlas])

  // Draw Before (current map read through given.reader)
  useEffect(() => {
    const canvas = beforeCanvasRef.current
    if (!canvas || !previewOpen || !given) return
    let alive = true
    let release: (() => void) | null = null
    void given.reader
      .read({ column: 0, row: 0, columns: given.width, rows: given.height })
      .then((val) => {
        if (!alive || val.kind !== 'map') return
        renderValueToCanvas(canvas, val, null, 320)
        if (!val.map.tiles.some((c) => c !== 0) || !effectiveTileset || !tilesetUrl) return
        release = loadImageCached(tilesetUrl, (img) => {
          if (!alive) return
          drawMaterialTiles(canvas, val.map, effectiveTileset, img, blendTableOf, terrainOf, blockingMaterials, goBetween)
        })
      })
      .catch(noteFailure('maps', 'Could not draw Before preview'))
    return () => {
      alive = false
      release?.()
    }
  }, [previewOpen, given, effectiveTileset, tilesetUrl, blendTableOf, terrainOf, blockingMaterials, goBetween])

  // Draw After (mutated preview)
  useEffect(() => {
    const canvas = afterCanvasRef.current
    if (!canvas || !previewOpen || !previewResult) return
    const previewMap = previewResult.map
    renderValueToCanvas(canvas, { kind: 'map', map: previewMap }, null, 320)
    if (!previewMap.tiles.some((c) => c !== 0) || !effectiveTileset || !tilesetUrl) return
    let alive = true
    const release = loadImageCached(tilesetUrl, (img) => {
      if (!alive) return
      drawMaterialTiles(canvas, previewMap, effectiveTileset, img, blendTableOf, terrainOf, blockingMaterials, goBetween)
    })
    return () => {
      alive = false
      release()
    }
  }, [previewOpen, previewResult, effectiveTileset, tilesetUrl, blendTableOf, terrainOf, blockingMaterials, goBetween])

  const dragCompare = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = compareBoxRef.current
    if (!box || e.button !== 0) return
    e.preventDefault()
    const update = (clientX: number) => {
      const r = box.getBoundingClientRect()
      if (r.width <= 0) return
      setSplitPct(Math.max(4, Math.min(96, ((clientX - r.left) / r.width) * 100)))
    }
    update(e.clientX)
    const onMove = (ev: PointerEvent) => update(ev.clientX)
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const pickMutator = (id: string) => {
    setPickedId(id)
    setPickerOpen(false)
    setRecent((prev) => [id, ...prev.filter((r) => r !== id)].slice(0, RECENT_LIMIT))
  }

  const updateSettings = (next: RecipeSettings) => {
    if (!picked) return
    setSettingsById((prev) => ({ ...prev, [picked.id]: next }))
  }

  const handleApply = async () => {
    if (!picked || !configuredGraph || !given || busy) return
    stopPreview()
    setBusy(true)
    try {
      const made = await generatedFor(map, { graph: configuredGraph })
      await applyStored(
        {
          graph: made.graph,
          ...(mapLayer ? { into: mapLayer.id } : {}),
          label: `Mutate: ${picked.name}`,
          ...(made.tileset ? { tileset: made.tileset } : {})
        },
        review
      )
      if (review) {
        toast.info('Review Mutation', `Previewing "${picked.name}" on "${map.name}" — Apply or Drop in the review bar.`)
      }
    } catch (err) {
      failed(`Could not apply "${picked.name}"`)(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <GraphCanvasSlate
      open={mutatorOpen}
      storageKey={storageKey}
      defaultDock="right"
      title="Map Mutators"
      shortTitle="Mutate"
      tag="MUTATE"
      defaultWidth={380}
      defaultHeight={580}
      minWidth={320}
      anchor="right"
      zIndex={47}
      onClose={() => setMutatorOpen(false)}
    >
      <div className="flex h-full min-h-0 flex-col font-ui">
        {/* Compact target map + Preview toggle + Graph header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-tint-cyan/35 bg-tint-cyan/8 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-tint-cyan" />
            <span className="truncate text-[11.5px] font-semibold text-ink">{map.name}</span>
            {mapLayer && (
              <span className="hidden items-center gap-0.5 text-[10px] text-dim sm:inline-flex">
                <Layers className="h-2.5 w-2.5 shrink-0" />
                <span className="max-w-20 truncate">{mapLayer.name}</span>
              </span>
            )}
            {given && <span className="shrink-0 font-data text-[10px] text-tint-cyan">{given.width}×{given.height}</span>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {given && picked && (
              <Button
                size="sm"
                variant={previewOpen ? 'secondary' : 'ghost'}
                icon={<Columns2 className="h-3 w-3" />}
                onClick={() => setPreviewOpen((v) => !v)}
                title="Toggle Before/After split preview"
              >
                Preview
              </Button>
            )}
            {picked && configuredGraph && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Sparkles className="h-3 w-3" />}
                onClick={() => openGenerator(configuredGraph)}
                title="Open this mutator in the full node editor"
              >
                Graph
              </Button>
            )}
          </div>
        </div>

        {!given && (
          <div className="shrink-0 p-2.5">
            <AlertBox className="flex flex-col gap-2">
              <div className="flex items-start gap-1.5 text-[11px]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>This map has no generated terrain data yet. Generate terrain first so Map Mutators have elevation, moisture, and biome fields to transform.</span>
              </div>
              <div className="flex justify-end">
                <Button size="sm" variant="secondary" icon={<Sparkles className="h-3 w-3" />} onClick={() => openGenerator()}>
                  Open Generator
                </Button>
              </div>
            </AlertBox>
          </div>
        )}

        {mutators.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <EmptyState title="No Map Mutators">
              Create or import a Map Mutator (a graph starting from a Map In node) in Map Studio to transform maps here.
            </EmptyState>
          </div>
        ) : (
          <>
            {/* Active Mutator Bar: full readable name + description + inline seed + reset + 1-click picker toggle */}
            {picked && (
              <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/45 tone-panel-80 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  className="group flex w-full flex-col gap-0.5 text-left cursor-pointer"
                  title="Switch Map Mutator"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink group-hover:text-accent">
                      {picked.name}
                    </span>
                    <span className="shrink-0 border border-line/45 px-1.5 py-0.5 font-label text-[9px] caps-8 text-dim">
                      {picked.category}
                    </span>
                    {pickerOpen ? <ChevronUp className="h-3.5 w-3.5 shrink-0 text-dim" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" />}
                  </div>
                  {picked.description && (
                    <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{picked.description}</span>
                  )}
                </button>

                {/* Inline Seed + Reset strip */}
                <div className="flex items-center gap-1.5 border-t border-line/30 pt-1.5">
                  <span className="shrink-0 font-label text-[9.5px] caps-8 text-faint">Seed</span>
                  <div className="min-w-0 flex-1">
                    <SeedField
                      value={settings.seed ?? String(picked.graph.seed ?? '')}
                      onChange={(seed) => updateSettings({ ...settings, seed })}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw className="h-3 w-3" />}
                    disabled={!settingsChanged(settings)}
                    onClick={() => updateSettings(NO_SETTINGS)}
                    title="Reset all properties to defaults"
                  >
                    Reset
                  </Button>
                </div>
              </div>
            )}

            {/* Collapsible Readable Mutator Picker (full names, descriptions, param counts) */}
            {pickerOpen && (
              <div className="flex max-h-64 shrink-0 flex-col gap-1.5 border-b border-line/50 tone-well-80 p-2.5">
                <SearchBar
                  value={pickerQuery}
                  onChange={setPickerQuery}
                  onClear={() => setPickerQuery('')}
                  placeholder="Search mutators by name or effect…"
                  count={pickerQuery.trim() ? filteredMutators.length : undefined}
                />
                <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
                  {filteredMutators.map((m) => {
                    const active = m.id === picked?.id
                    const paramCount = propertyInputs(m.graph).filter(hasPortEditor).length
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => pickMutator(m.id)}
                        className={cn(
                          'flex w-full flex-col gap-0.5 border px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                          active ? 'border-accent bg-accent/12' : 'border-line/40 tone-panel-70 hover:border-line'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn('min-w-0 truncate text-[11.5px] font-semibold', active ? 'text-accent' : 'text-ink')}>
                            {m.name}
                          </span>
                          <span className="shrink-0 font-data text-[10px] text-faint">
                            {m.category} · {paramCount} {paramCount === 1 ? 'prop' : 'props'}
                          </span>
                        </div>
                        {m.description && (
                          <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{m.description}</span>
                        )}
                      </button>
                    )
                  })}
                  {filteredMutators.length === 0 && (
                    <div className="py-4 text-center text-[11px] text-faint">No matching mutators.</div>
                  )}
                </div>
              </div>
            )}

            {/* Toggleable Before / After Split Preview */}
            {previewOpen && given && picked && (
              <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/45 tone-well-70 p-2.5">
                <div className="flex items-center justify-between gap-2 text-[10px] text-dim">
                  <span className="font-label caps-8">Before / After · drag divider</span>
                  <div className="flex items-center gap-1.5">
                    {preview.running ? (
                      <Button size="sm" variant="danger" icon={<Square className="h-2.5 w-2.5" />} onClick={stopPreview}>
                        Stop
                      </Button>
                    ) : preview.stale ? (
                      <Button size="sm" variant="secondary" icon={<Play className="h-2.5 w-2.5" />} onClick={preview.runNow}>
                        Run
                      </Button>
                    ) : (
                      <span className="font-data text-faint">{previewIssue ? 'Issue' : 'Ready'}</span>
                    )}
                  </div>
                </div>

                {previewIssue ? (
                  <div className="flex h-32 items-center justify-center border border-line/35 bg-bg px-3 text-center text-[10.5px] text-alert">
                    {previewIssue}
                  </div>
                ) : (
                  <div
                    ref={compareBoxRef}
                    onPointerDown={dragCompare}
                    className="relative h-40 w-full cursor-ew-resize select-none overflow-hidden border border-line/45 bg-bg"
                  >
                    <canvas ref={afterCanvasRef} className="absolute inset-0 h-full w-full object-contain [image-rendering:pixelated]" />
                    <canvas
                      ref={beforeCanvasRef}
                      className="absolute inset-0 h-full w-full object-contain [image-rendering:pixelated]"
                      style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    />
                    <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${splitPct}%` }} />
                    <span className="pointer-events-none absolute left-1.5 top-1.5 border border-line/50 tone-panel-90 px-1.5 py-0.5 font-label text-[9px] caps-8 text-dim">
                      Before
                    </span>
                    <span className="pointer-events-none absolute right-1.5 top-1.5 border border-accent/60 tone-panel-90 px-1.5 py-0.5 font-label text-[9px] caps-8 text-accent">
                      After
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Scalable Dense 2-Column Property Inspector */}
            {picked && configuredGraph && (
              <RecipeRunner
                compact
                recipe={picked}
                settings={settings}
                onChange={updateSettings}
                onEditGraph={() => openGenerator(configuredGraph)}
              />
            )}
          </>
        )}

        {/* Bottom Work + Apply bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line/50 tone-panel-90 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <StudioWork subjects={[map.id]} />
            {!busy && !preview.running && (
              <span className="truncate text-[10.5px] text-dim">
                {picked ? (review ? 'Applies with change review' : 'Undoable with Ctrl+Z') : 'Pick a mutator'}
              </span>
            )}
          </div>
          <Button
            size="sm"
            variant="primary"
            icon={<Wand2 className="h-3.5 w-3.5" />}
            disabled={!picked || !given || busy}
            onClick={() => void handleApply()}
            title={
              !given
                ? 'Generate terrain on this map before running a mutator'
                : picked
                  ? `Run "${picked.name}" across "${map.name}"`
                  : 'Pick a Map Mutator first'
            }
          >
            {busy ? 'Applying…' : `Apply to ${map.name}`}
          </Button>
        </div>
      </div>
    </GraphCanvasSlate>
  )
}
