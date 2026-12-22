import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  Copy,
  Download,
  Eye,
  Map as MapIcon,
  Maximize2,
  Pause,
  Pin,
  Play,
  Save,
  Sliders,
  Sparkles,
  Square,
  Stamp,
  Trash2,
  Upload
} from 'lucide-react'
import type { Tileset } from '@shared/maps'
import {
  WANG_TERRAIN_COLORS,
  binaryOf,
  isDungeonMap,
  pickRoomAtCanvas,
  type DungeonTerrainMapping,
  type OverworldTerrainMapping,
  type ParsedWangTileset
} from 'agent_map_gen'
import type { MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'
import { blockingTileCodes, mapGenMaterialRegistry, materialTerrains } from '@shared/extensions/mapGen/materials'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import {
  formatMapRecipeDsl,
  inlineKey,
  isGrid,
  nodeOutputs,
  nodeParams,
  type GraphNodeRun,
  type GraphNodeSpec,
  type MapNodeSpec,
  type GraphRun,
  type GraphValue,
  type MapValue,
  type ShapeItem
} from '@shared/graphTypes'
import { draftDimensions, estimateGraphBytes } from '@shared/mapGen/boundedCache'
import { MapGenRunner } from './generator/mapGenWorkerClient'
import { useMapGenPerfSettings } from './generator/mapGenPerfSettings'
import { RecipeGallery } from './generator/RecipeGallery'
import { cn } from '../../lib/cn'
import { useUndoableState } from '../../lib/commandHistory'
import { useExtensions } from '../../lib/useExtensions'
import { useViewPlace } from '../../lib/viewPlace'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { failed } from '../../lib/notify'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { Button, Input, Segmented } from '../ui'
import { ExtensionSchemaInspector } from '../canvasEditor'
import { GraphCanvasSlate, GraphProblemsPanel, GraphSlateStackProvider, NodeGraphEditor, useGraphDocEditor } from '../nodeGraph'
import type { GenerateConfig } from './GenerateMapModal'
import type { ActiveTerrainStamp } from './MapInteractionOverlay'
import { mapGenInspectorRegistry } from './generator/inspectors/registry'
import { mapGenGraphCheckRegistry } from './generator/problems'
import { MaterialTilesContext } from './generator/materials/MaterialTilesContext'
import { drawMaterialTiles } from './generator/materials/drawMaterialTiles'
import { loadImageCached } from './TilesetTileThumb'
import { assetUrl, useAsset, useData } from '../../store/data'
import { useApp } from '../../store/app'
import { engine } from '../../lib/ipc'
import { renderValueToCanvas } from './generator/renderSignalToCanvas'
import { FieldViewPicker } from './generator/FieldViewPicker'
import { NODE_PICTURE_HEIGHT, NodeBackdrop, NodePicture, isSpatial } from './generator/NodeLook'
import type { MapGraph, MapGraphNode } from '@shared/mapGen/nodes/graph'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../store/mapGraphs'
import { mapGraphResult, outputNodeOf, type MapGraphResult } from '@shared/mapGen/nodes/result'
import { recipeOf, type MapGenRecipe } from '@shared/mapGen/recipeParts'
import { mapRecipeRegistry } from '@shared/extensions/mapGen/recipes'
import '@shared/mapGen'
import './generator/inspectors/builtins'
import './generator/mapNodes/portEditors'
import '../canvasEditor/PictureParamControl'

export interface ExtendedGenerateConfig extends GenerateConfig {
  archetype?: MapGeneratorArchetype
  overworldMapping?: OverworldTerrainMapping
  dungeonMapping?: DungeonTerrainMapping
  extractAnchors?: boolean
  /** Pre-evaluated output from the Node-Graph Map Generator Studio. */
  prebuilt?: MapGraphResult
  /** The graph it came from: kept on the Blueprint so the same Map can be made again from it. */
  graph?: MapGraph
}

type StudioSlateId = 'preview' | 'inspector' | 'recipes' | 'problems'

function makeSeed(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** A node that draws a picture of its output gets a taller body for it. */
const mapNodeBody = (def: GraphNodeSpec, run: GraphNodeRun | undefined) =>
  def.look?.picture && isSpatial(run?.outputs[def.look.picture]) ? { bodyHeight: NODE_PICTURE_HEIGHT, bodyFlush: true } : { bodyHeight: 28 }

/** A map graph's entry Size is the graph's own size too. */
function sizeFromEntry(graph: MapGraph, nodeId: string, portId: string, raw: unknown): MapGraph {
  const node = graph.nodes.find((n) => n.id === nodeId)
  if (!node || portId !== 'size' || !mapNodeRegistry.get(node.kind)?.isEntry || !Array.isArray(raw)) return graph
  const [w, h] = raw.map((v) => Math.round(Number(v)))
  return { ...graph, width: Number.isFinite(w) ? w : graph.width, height: Number.isFinite(h) ? h : graph.height }
}

/** The value a node shows in the preview: its first output that gave one. */
function firstOutput(def: MapNodeSpec | undefined, params: Record<string, unknown>, outputs: Partial<Record<string, GraphValue>> | undefined) {
  if (!def || !outputs) return null
  for (const o of nodeOutputs(def, params)) if (outputs[o.id]) return outputs[o.id] ?? null
  return null
}

function cloneGraph(g: MapGraph): MapGraph {
  return {
    ...g,
    nodes: g.nodes.map((n) => ({ ...n, params: structuredClone(n.params) })),
    edges: g.edges.map((e) => ({ ...e }))
  }
}

/**
 * Full-Viewport Node-Graph Map Generator Studio:
 * - Built directly on Seven's reusable `NodeGraphEditor`, `GraphCanvasSlate`,
 *   `mapNodeRegistry`, and `ExtensionSchemaInspector`.
 * - Click any node to live-preview its intermediate output in the pannable/zoomable Preview Slate
 *   (or pin the preview to `Map Output` while tweaking upstream nodes).
 * - Vault-persisted recipes + drop-in extensibility for Seven Modules & `<SEVEN_HOME>/extensions/`.
 */
export function MapGeneratorSlateBody({
  activeTileset,
  initialRecipeId,
  initialGraph,
  applyLabel = 'Apply to Map',
  onGenerate,
  onArmStamp,
  onClose
}: {
  activeTileset?: Tileset | null
  initialRecipeId?: string
  initialGraph?: MapGraph
  applyLabel?: string
  onGenerate: (config: ExtendedGenerateConfig) => Promise<void>
  onArmStamp: (stamp: ActiveTerrainStamp) => void
  onClose?: () => void
}) {
  const registeredNodes = useExtensions(mapNodeRegistry)
  const registeredRecipes = useExtensions(mapRecipeRegistry)
  const builtinRecipes = useMemo(() => registeredRecipes.map(recipeOf), [registeredRecipes])
  useEffect(ensureMapGraphStoreLoaded, [])
  const savedGraphs = useMapGraphStore((s) => s.graphs)
  const saveMapGraph = useMapGraphStore((s) => s.save)
  const removeMapGraph = useMapGraphStore((s) => s.remove)
  const [savedNodeDefaults, setSavedNodeDefaults] = useViewPlace<Record<string, Record<string, unknown>>>(
    'mapGenerator.nodeDefaults.v1',
    {}
  )

  const allRecipes = useMemo<MapGenRecipe[]>(
    () => [
      ...builtinRecipes,
      ...savedGraphs.map((g) => ({
        id: g.id,
        name: g.name,
        category: 'Saved' as const,
        description: g.description ?? `${g.nodes.length} nodes · ${g.width}×${g.height}`,
        tags: g.tags ?? [],
        graph: g,
        builtin: false
      }))
    ],
    [builtinRecipes, savedGraphs]
  )

  const [activeRecipeId, setActiveRecipeId] = useState<string>(
    () => initialRecipeId ?? builtinRecipes[0]?.id ?? 'builtin:overworld:stamped'
  )
  const [graph, setGraph, graphHistory] = useUndoableState<MapGraph>('map-generator', () => {
    if (initialGraph) return cloneGraph(initialGraph)
    const first = builtinRecipes[0]
    return first
      ? { ...cloneGraph(first.graph), seed: makeSeed() }
      : { id: 'custom', name: 'Custom Graph', width: 200, height: 200, seed: makeSeed(), nodes: [], edges: [] }
  })
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() => graph.nodes[1]?.id ?? graph.nodes[0]?.id ?? null)
  const [openSlates, setOpenSlates] = useState<StudioSlateId[]>(['preview', 'inspector'])
  const [previewMode, setPreviewMode] = useState<'selected' | 'output'>('output')
  const [previewField, setPreviewField] = useState<string | null>(null)
  /** Starts at 1 so the initial graph lays out cleanly by real node sizes, and increments on recipe load. */
  const [layoutKey, setLayoutKey] = useState(1)
  const layoutPendingRef = useRef(false)
  const [recipeNameDraft, setRecipeNameDraft] = useState('')
  const [busy, setBusy] = useState(false)

  // Derive canonical target dimensions from Map Root's `size` input (single source of truth)
  const rootSize = useMemo(() => {
    const root = graph.nodes.find((n) => n.kind === 'root')
    const raw = root?.params[inlineKey('size')]
    if (Array.isArray(raw) && raw.length >= 2 && typeof raw[0] === 'number' && typeof raw[1] === 'number') {
      return { width: Math.max(16, Math.round(raw[0])), height: Math.max(16, Math.round(raw[1])) }
    }
    return { width: graph.width, height: graph.height }
  }, [graph.nodes, graph.width, graph.height])

  useEffect(() => {
    if (rootSize.width === graph.width && rootSize.height === graph.height) return
    setGraph((prev) => (prev.width === rootSize.width && prev.height === rootSize.height ? prev : { ...prev, width: rootSize.width, height: rootSize.height }))
  }, [rootSize.width, rootSize.height])

  // Custom parsed .tsx Wangset for visual swatch preview in WangTerrainMapper
  const [customWang, setCustomWang] = useState<ParsedWangTileset | null>(null)

  const isSlateOpen = (id: StudioSlateId) => openSlates.includes(id)
  const toggleSlate = (id: StudioSlateId) =>
    setOpenSlates((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]))

  // Off-thread worker runner with bounded memory cache & zero-retention teardown on unmount
  const perf = useMapGenPerfSettings()
  const runnerRef = useRef<MapGenRunner>(new MapGenRunner())
  const [evalResult, setEvalResult] = useState<GraphRun | null>(null)
  const [previewQuality, setPreviewQuality] = useState<'draft' | 'full'>('full')
  const [liveEval, setLiveEval] = useState(true)
  const [evaluating, setEvaluating] = useState(false)
  const [stale, setStale] = useState(false)
  const [cacheBytes, setCacheBytes] = useState(0)
  const [runTrigger, setRunTrigger] = useState(0)
  const lastManualTriggerRef = useRef(0)

  const effectiveDraft = useMemo(
    () => (previewQuality === 'draft' ? draftDimensions(graph.width, graph.height, perf.draftMaxSide) : { width: graph.width, height: graph.height, scaled: false }),
    [previewQuality, graph.width, graph.height, perf.draftMaxSide]
  )

  useEffect(() => {
    const runner = runnerRef.current
    return () => {
      runner.dispose()
      if (previewCanvasRef.current) {
        previewCanvasRef.current.width = 0
        previewCanvasRef.current.height = 0
      }
    }
  }, [])

  const triggerManualRun = useCallback(() => {
    setRunTrigger((n) => n + 1)
  }, [])

  const handleStopRun = useCallback(() => {
    runnerRef.current.cancel()
    setEvaluating(false)
    setStale(true)
    setCacheBytes(0)
    toast.info('Stopped map evaluation and freed worker memory')
  }, [])

  const handleClearCache = useCallback(() => {
    runnerRef.current.clearCache()
    setCacheBytes(0)
    toast.info('Cleared map generator cache')
  }, [])

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        triggerManualRun()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [triggerManualRun])

  useEffect(() => {
    const isManual = runTrigger !== lastManualTriggerRef.current
    if (!liveEval && !isManual) {
      setStale(true)
      return
    }
    lastManualTriggerRef.current = runTrigger
    let cancelled = false
    const delay = isManual ? 0 : 110
    const timer = window.setTimeout(() => {
      const outId = outputNodeOf(graph)?.id
      const keepIds = [outId, selectedNodeId].filter((id): id is string => Boolean(id))
      const maxSide = previewQuality === 'draft' ? perf.draftMaxSide : undefined
      setEvaluating(true)
      setStale(false)
      void runnerRef.current
        .run(graph, { maxSide, budgetMb: perf.cacheBudgetMb, keepIds })
        .then((res) => {
          if (cancelled || res.cancelled) return
          setEvalResult(res.run)
          setCacheBytes(res.cacheBytes)
          setEvaluating(false)
          if (layoutPendingRef.current) {
            layoutPendingRef.current = false
            setLayoutKey((k) => k + 1)
          }
        })
        .catch((err) => {
          if (cancelled) return
          setEvaluating(false)
          noteFailure('Map generator graph evaluation failed', err)
        })
    }, delay)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [graph, previewQuality, liveEval, runTrigger, perf.draftMaxSide, perf.cacheBudgetMb])

  // Pan & zoom live preview canvas state
  const stageRef = useRef<HTMLDivElement>(null)
  const previewViewportRef = useRef<HTMLDivElement>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const previewMapRef = useRef<MapValue | null>(null)
  const [hoveredRoom, setHoveredRoom] = useState<ShapeItem | null>(null)
  const [previewSummary, setPreviewSummary] = useState('')
  const [cam, setCam] = useState<{ x: number; y: number; zoom: number }>({ x: 0, y: 0, zoom: 1 })
  const [panning, setPanning] = useState(false)
  const panDragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null)
  const hasAutoFitRef = useRef(false)

  const fitPreview = useCallback(() => {
    const vp = previewViewportRef.current
    const canvas = previewCanvasRef.current
    if (!vp || !canvas || canvas.width === 0 || canvas.height === 0) return
    const availW = Math.max(120, vp.clientWidth - 28)
    const availH = Math.max(120, vp.clientHeight - 28)
    const nextZoom = Math.min(8, Math.max(0.25, Math.min(availW / canvas.width, availH / canvas.height)))
    setCam({ x: 0, y: 0, zoom: Number(nextZoom.toFixed(2)) })
  }, [])

  useEffect(() => {
    const vp = previewViewportRef.current
    if (!vp) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = vp.getBoundingClientRect()
      const cx = e.clientX - (rect.left + rect.width / 2)
      const cy = e.clientY - (rect.top + rect.height / 2)
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
      setCam((prev) => {
        const nextZoom = Math.min(16, Math.max(0.2, prev.zoom * factor))
        const ratio = nextZoom / prev.zoom
        return {
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
          zoom: Number(nextZoom.toFixed(3))
        }
      })
    }
    vp.addEventListener('wheel', onWheel, { passive: false })
    return () => vp.removeEventListener('wheel', onWheel)
  }, [openSlates])

  const outputNodeId = outputNodeOf(graph)?.id ?? null
  /** The value a node shows: its first output that gave one. */
  const nodeValue = useCallback(
    (nodeId: string | null) => {
      const n = nodeId ? graph.nodes.find((node) => node.id === nodeId) : undefined
      return n ? firstOutput(mapNodeRegistry.get(n.kind), n.params, evalResult?.nodes.get(n.id)?.outputs) : null
    },
    [graph.nodes, evalResult]
  )

  const previewNodeId = useMemo(() => {
    if (previewMode === 'output') return outputNodeId ?? selectedNodeId
    if (selectedNodeId && nodeValue(selectedNodeId)) return selectedNodeId
    return outputNodeId ?? selectedNodeId
  }, [previewMode, outputNodeId, selectedNodeId, nodeValue])

  const previewValue = useMemo(() => nodeValue(previewNodeId), [nodeValue, previewNodeId])
  const previewMap = previewValue?.kind === 'map' ? previewValue.map : null

  const previewNodeLabel = useMemo(() => {
    if (!previewNodeId) return 'Output'
    const n = graph.nodes.find((node) => node.id === previewNodeId)
    const def = n ? mapNodeRegistry.get(n.kind) : undefined
    return n?.label || def?.label || 'Node'
  }, [graph.nodes, previewNodeId])

  const materials = useExtensions(mapGenMaterialRegistry)
  const outputNode = outputNodeId ? graph.nodes.find((n) => n.id === outputNodeId) : undefined
  const wangTerrains = outputNode?.params.terrains as Record<string, string> | undefined
  const recipeTilesetId = (outputNode?.params.tilesetAssetId as string | undefined) || null
  const globalDefaultTilesetId = useApp((s) => s.settings?.defaultTilesetAssetId ?? null)
  const overrideTilesetId = recipeTilesetId ?? globalDefaultTilesetId
  const terrainNames = customWang ? customWang.colors : WANG_TERRAIN_COLORS
  const terrainOf = useMemo(() => materialTerrains(materials, terrainNames, wangTerrains), [materials, terrainNames, wangTerrains])
  const blockingMaterials = useMemo(() => blockingTileCodes(materials), [materials])
  const [defaultTileset, setDefaultTileset] = useState<Tileset | null>(null)
  useEffect(() => {
    if (activeTileset && !recipeTilesetId) return
    let alive = true
    engine('maps.ensureDefaultTileset', { overrideAssetId: overrideTilesetId })
      .then((bundled) => {
        if (!alive || !bundled) return
        useData.getState().onAsset(bundled.asset.id, bundled.asset)
        setDefaultTileset({
          id: '__bundled_terrain__',
          name: bundled.name,
          image: bundled.asset.id,
          first: 1,
          tile: bundled.tile,
          columns: bundled.columns,
          count: bundled.count,
          margin: bundled.margin,
          spacing: bundled.spacing,
          ...(bundled.bleedInset ? { bleedInset: bundled.bleedInset } : {}),
          ...(bundled.wangAssetId ? { wangAssetId: bundled.wangAssetId } : {}),
          ...(bundled.resolver ? { resolver: bundled.resolver } : {})
        })
      })
      .catch(noteFailure('maps', 'Could not load default terrain tileset'))
    return () => {
      alive = false
    }
  }, [activeTileset, recipeTilesetId, overrideTilesetId])

  const effectiveTileset = (recipeTilesetId ? defaultTileset ?? activeTileset : activeTileset ?? defaultTileset) ?? null
  const materialTiles = useMemo(
    () => ({ tileset: effectiveTileset, customWang, setCustomWang, terrainOf, terrains: terrainNames }),
    [effectiveTileset, customWang, terrainOf, terrainNames]
  )
  const tilesetAsset = useAsset(effectiveTileset?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''

  useEffect(() => {
    const canvas = previewCanvasRef.current
    if (!canvas) return
    setPreviewSummary(renderValueToCanvas(canvas, previewValue, previewField))
    previewMapRef.current = previewMap && !previewField && isDungeonMap(previewMap) ? previewMap : null
    setHoveredRoom(null)
    if (!hasAutoFitRef.current && previewValue) {
      hasAutoFitRef.current = true
      requestAnimationFrame(() => fitPreview())
    }
    const tileset = effectiveTileset
    if (!previewMap || !previewMap.tiles.some((c) => c !== 0) || previewField || !tileset || !tilesetUrl) return
    let alive = true
    const release = loadImageCached(tilesetUrl, (img) => {
      if (!alive) return
      setPreviewSummary(drawMaterialTiles(canvas, previewMap, tileset, img, terrainOf, blockingMaterials))
    })
    return () => {
      alive = false
      release()
    }
  }, [previewValue, previewMap, previewField, fitPreview, effectiveTileset, tilesetUrl, terrainOf, blockingMaterials])

  const handlePreviewPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setPanning(true)
    panDragRef.current = { x: cam.x, y: cam.y, startX: e.clientX, startY: e.clientY }
  }

  const handlePreviewPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    if (!drag) return
    setCam((prev) => ({
      ...prev,
      x: drag.x + (e.clientX - drag.startX),
      y: drag.y + (e.clientY - drag.startY)
    }))
  }

  const handlePreviewPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!panDragRef.current) return
    panDragRef.current = null
    setPanning(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // ignore if already released
    }
  }

  const handlePreviewHover = (e: MouseEvent<HTMLCanvasElement>) => {
    if (panDragRef.current) return
    const canvas = previewCanvasRef.current
    const res = previewMapRef.current
    if (!canvas || !res) {
      if (hoveredRoom) setHoveredRoom(null)
      return
    }
    const room = pickRoomAtCanvas(canvas, res, e.clientX, e.clientY)
    if (room?.id !== hoveredRoom?.id) setHoveredRoom(room)
  }

  // Load a recipe into the graph editor
  const loadRecipe = (recipeId: string) => {
    const rec = allRecipes.find((r) => r.id === recipeId)
    if (!rec) return
    setActiveRecipeId(rec.id)
    runnerRef.current.clearCache()
    setCacheBytes(0)
    hasAutoFitRef.current = false
    const cloned = cloneGraph(rec.graph)
    cloned.seed = graph.seed || makeSeed()
    setGraph(cloned)
    layoutPendingRef.current = rec.builtin === true
    const pickId = cloned.nodes.find((n) => n.kind !== 'root')?.id ?? cloned.nodes[0]?.id ?? null
    setSelectedNodeId(pickId)
  }

  const graphChecks = useExtensions(mapGenGraphCheckRegistry)
  const { editorProps, problems, applyFix, typesLine, selected } = useGraphDocEditor<MapGraphNode, MapGraph>({
    nodes: mapNodeRegistry,
    defs: registeredNodes,
    graph,
    setGraph,
    run: evalResult,
    checks: graphChecks,
    clipboardScope: 'mapgen',
    selectedNodeId,
    onSelectNode: setSelectedNodeId,
    nodeDefaults: savedNodeDefaults,
    afterInline: sizeFromEntry,
    bodyOf: mapNodeBody
  })
  const problemErrors = problems.filter((p) => p.severity === 'error').length

  const selectedNode = selected?.node ?? null
  const selectedDef = selected?.def ?? null
  const SelectedInspector = selectedDef?.inspector ? mapGenInspectorRegistry.get(selectedDef.inspector)?.component : undefined

  const keepSelectedNodeDefaults = () => {
    if (!selectedNode || !selectedDef) return
    setSavedNodeDefaults({
      ...savedNodeDefaults,
      [selectedDef.id]: nodeParams(selectedDef, selectedNode.params)
    })
    toast.success(`Saved defaults for ${selectedDef.label}`)
  }

  const handleSaveRecipe = async () => {
    const name = recipeNameDraft.trim() || `${graph.name} (Copy)`
    const saved = await saveMapGraph({ ...cloneGraph(graph), id: '', name })
    setActiveRecipeId(saved.id)
    setRecipeNameDraft('')
    toast.success(`Saved recipe "${name}" to vault`)
  }

  const handleDeleteRecipe = async (id: string) => {
    await removeMapGraph(id)
    toast.info('Deleted saved recipe')
  }

  const handleExportRecipe = async () => {
    try {
      const existing = savedGraphs.find((g) => g.id === activeRecipeId)
      const target = existing ? await saveMapGraph({ ...cloneGraph(graph), id: existing.id }) : await saveMapGraph({ ...cloneGraph(graph), id: '', name: recipeNameDraft.trim() || graph.name })
      setActiveRecipeId(target.id)
      openPortableExport({ items: [{ kind: 'mapgraph', id: target.id, title: target.name }] })
    } catch (err) {
      failed('Could not export map recipe')(err)
    }
  }

  const handleCopyDsl = async () => {
    try {
      const text = formatMapRecipeDsl(graph, mapNodeRegistry, { includePositions: false })
      await navigator.clipboard.writeText(text)
      toast.success('Copied .maprecipe to clipboard')
    } catch (err) {
      failed('Could not copy .maprecipe')(err)
    }
  }

  const handleOpenImport = () => {
    openPortableImport({
      targetKind: 'mapgraph',
      onImported: (imported) => {
        const hit = imported.find((e) => e.kind === 'mapgraph')
        if (!hit) return
        void useMapGraphStore
          .getState()
          .refresh()
          .then(() => {
            const loaded = useMapGraphStore.getState().graphs.find((g) => g.id === hit.id)
            if (!loaded) return
            runnerRef.current.clearCache()
            setCacheBytes(0)
            hasAutoFitRef.current = false
            setGraph(cloneGraph(loaded))
            setActiveRecipeId(loaded.id)
            setSelectedNodeId(loaded.nodes[0]?.id ?? null)
          })
          .catch(failed('Could not load imported map recipe'))
      }
    })
  }

  // Arm the selected node's shape (a number that differs per cell) as a Map Editor paint stamp
  const selectedValue = nodeValue(selectedNodeId)
  const selectedComp = selectedValue?.kind === 'number' ? selectedValue.lanes[0] : undefined
  const selectedMaskSignal = selectedComp !== undefined && isGrid(selectedComp) ? selectedComp : null

  const handleArmSelectedStamp = () => {
    if (!selectedMaskSignal) return
    const { width, height } = selectedMaskSignal
    onArmStamp({
      label: `${selectedDef?.label ?? 'Stamp'} ${width}×${height}`,
      width,
      height,
      mask: binaryOf(selectedMaskSignal.values)
    })
    toast.success(`Armed ${width}×${height} stamp — click map to place`)
  }

  // Apply final Map Output signal to MapScreen (always runs at true full target resolution, then releases cache)
  const handleApplyToMap = async () => {
    const estMb = Math.round(estimateGraphBytes(graph.width, graph.height, graph.nodes.length) / (1024 * 1024))
    if (estMb > perf.cacheBudgetMb) {
      toast.info(`Baking full ${graph.width}×${graph.height} map (~${estMb} MB working set)…`)
    }
    setBusy(true)
    setEvaluating(true)
    try {
      const outId = outputNodeOf(graph)?.id
      const res = await runnerRef.current.run(graph, {
        budgetMb: perf.cacheBudgetMb,
        keepIds: outId ? [outId] : []
      })
      if (res.cancelled) return
      setEvalResult(res.run)
      setCacheBytes(res.cacheBytes)
      const out = mapGraphResult(graph, res.run)
      if (!out) {
        toast.info('Map Output needs a Map: wire one into it first')
        return
      }
      await onGenerate({
        type: isDungeonMap(out.map) ? 'dungeon' : 'overworld',
        kind: 'graph',
        width: out.map.width,
        height: out.map.height,
        seed: graph.seed,
        config: {},
        prebuilt: out,
        graph: cloneGraph(graph)
      })
      // Release intermediate buffers immediately after baking
      runnerRef.current.clearCache()
      setCacheBytes(0)
    } catch (err) {
      failed('Could not apply map')(err)
    } finally {
      setEvaluating(false)
      setBusy(false)
    }
  }

  const handleCopyRecipe = async (rec: MapGenRecipe) => {
    try {
      const text = formatMapRecipeDsl(rec.graph, mapNodeRegistry, {
        includePositions: false,
        meta: { id: rec.id, name: rec.name, category: rec.category, description: rec.description, tags: [...(rec.tags ?? [])] }
      })
      await navigator.clipboard.writeText(text)
      toast.success(`Copied "${rec.name}" as .maprecipe`)
    } catch (err) {
      failed('Could not copy .maprecipe')(err)
    }
  }

  return (
    <MaterialTilesContext.Provider value={materialTiles}>
    <div ref={stageRef} className="flex h-full w-full flex-col overflow-hidden bg-bg select-none">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/50 tone-panel-90 px-3 py-1.5">
        <div className="flex items-center gap-2">
          {onClose && (
            <Button size="sm" variant="ghost" icon={<ArrowLeft className="h-3.5 w-3.5" />} onClick={onClose} title="Return to Map Editor">
              Map
            </Button>
          )}
          <MapIcon className="h-4 w-4 text-accent" />
          <span className="font-display text-[13px] font-bold text-ink">Map Generator</span>
          <span className="font-ui text-[11px] text-dim">— {graph.name}</span>
          <span className="border border-line/45 tone-well-70 px-1.5 py-0.5 font-data text-[10px] text-dim" title="Target size set on Map Root">
            {rootSize.width}×{rootSize.height}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={previewQuality === 'draft' ? 'secondary' : 'ghost'}
            onClick={() => setPreviewQuality((q) => (q === 'draft' ? 'full' : 'draft'))}
            title={
              previewQuality === 'draft'
                ? `Draft preview (${effectiveDraft.width}×${effectiveDraft.height} of ${rootSize.width}×${rootSize.height}) — click for Full resolution`
                : `Full preview (${rootSize.width}×${rootSize.height}) — click for fast Draft (≤${perf.draftMaxSide}px)`
            }
          >
            {previewQuality === 'draft' ? (effectiveDraft.scaled ? `Draft ${effectiveDraft.width}×${effectiveDraft.height}` : 'Draft') : 'Full'}
          </Button>

          <Button
            size="sm"
            variant={liveEval ? 'secondary' : 'ghost'}
            icon={liveEval ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            onClick={() => setLiveEval((v) => !v)}
            title={liveEval ? 'Live auto-evaluation ON — click to pause (manual Run)' : 'Live auto-evaluation PAUSED — click to resume'}
          >
            {liveEval ? 'Live' : 'Paused'}
          </Button>

          {evaluating ? (
            <Button size="sm" variant="danger" icon={<Square className="h-3 w-3" />} onClick={handleStopRun} title="Stop evaluation immediately and free worker memory">
              Stop
            </Button>
          ) : (
            (!liveEval || stale) && (
              <Button size="sm" variant={stale ? 'primary' : 'secondary'} icon={<Play className="h-3 w-3" />} onClick={triggerManualRun} title="Run graph now (Ctrl+Enter)">
                Run
              </Button>
            )
          )}

          {cacheBytes >= 16 * 1024 * 1024 && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 className="h-3 w-3" />}
              onClick={handleClearCache}
              title={`Cached node buffers: ${(cacheBytes / (1024 * 1024)).toFixed(0)} MB — click to clear`}
            >
              {Math.round(cacheBytes / (1024 * 1024))}MB
            </Button>
          )}

          <span className="h-4 w-px bg-line/40" />

          <Button size="sm" variant="ghost" icon={<Upload className="h-3.5 w-3.5" />} onClick={handleOpenImport} title="Import Map Recipe (paste .maprecipe / JSON, or choose a file)">
            Import
          </Button>

          <Button size="sm" variant="ghost" icon={<Download className="h-3.5 w-3.5" />} onClick={() => void handleExportRecipe()} title="Export Map Recipe (PNG card, JSON, or .sevenpack bundle)">
            Export
          </Button>

          <Button size="sm" variant="ghost" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => void handleCopyDsl()} title="Copy .maprecipe text for an agent" />

          <Button size="sm" variant="primary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => void handleApplyToMap()} disabled={busy}>
            {busy ? 'Applying…' : applyLabel}
          </Button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
      <GraphSlateStackProvider>
        <NodeGraphEditor
          editorId="map-generator-graph"
          {...editorProps}
          layoutKey={layoutKey}
          layoutFlow="data"
          history={graphHistory}
          className="h-full w-full"
          renderNodeBody={(item) => {
            const def = mapNodeRegistry.get(item.data.kind)
            const run = evalResult?.nodes.get(item.id)
            const issue = run?.issues[0]
            const look = def?.look
            const picture = look?.picture ? run?.outputs[look.picture] : undefined
            const badge = previewNodeId === item.id && (
              <span className="shrink-0 rounded-sm bg-accent/20 px-1 py-0.5 font-mono text-[8.5px] font-bold text-accent">VIEW</span>
            )
            if (!issue && picture && isSpatial(picture)) {
              return (
                <div className="relative h-full w-full">
                  <NodePicture value={picture} />
                  {look?.types && <span className="absolute inset-x-0 top-0 truncate tone-panel-80 px-1.5 py-0.5 text-[9px] text-dim">{typesLine(item.data)}</span>}
                  {badge && <span className="absolute right-1 top-1">{badge}</span>}
                </div>
              )
            }
            const line = issue || (look?.types ? typesLine(item.data) : '') || def?.summarize?.(item.data.params, run?.outputs ?? null) || item.data.kind
            return (
              <div className="relative flex h-full items-center justify-between gap-2 px-1 text-[10px]">
                {!issue && look?.backdrop && <NodeBackdrop value={run?.outputs[look.backdrop]} />}
                <span className={cn('relative truncate', issue ? 'text-alert' : 'text-dim')}>{line}</span>
                {badge}
              </div>
            )
          }}
          toolbarExtra={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleSlate('preview')}
                className={cn(
                  'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-semibold cursor-pointer',
                  isSlateOpen('preview')
                    ? 'border-accent bg-accent/20 text-accent'
                    : 'border-line/55 tone-well-70 text-dim hover:text-ink'
                )}
              >
                <Eye className="h-3 w-3" />
                <span>Preview</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSlate('inspector')}
                className={cn(
                  'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-semibold cursor-pointer',
                  isSlateOpen('inspector')
                    ? 'border-accent bg-accent/20 text-accent'
                    : 'border-line/55 tone-well-70 text-dim hover:text-ink'
                )}
              >
                <Sliders className="h-3 w-3" />
                <span>Inspector</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSlate('recipes')}
                className={cn(
                  'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-semibold cursor-pointer',
                  isSlateOpen('recipes')
                    ? 'border-accent bg-accent/20 text-accent'
                    : 'border-line/55 tone-well-70 text-dim hover:text-ink'
                )}
              >
                <BookMarked className="h-3 w-3" />
                <span>Recipes</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSlate('problems')}
                title={problems.length ? `${problems.length} problem${problems.length === 1 ? '' : 's'} in this graph` : 'No problems'}
                className={cn(
                  'inline-flex h-7 items-center gap-1 border px-2 font-label text-[10px] font-semibold cursor-pointer',
                  isSlateOpen('problems')
                    ? 'border-accent bg-accent/20 text-accent'
                    : problemErrors
                      ? 'border-alert/60 tone-well-70 text-alert'
                      : 'border-line/55 tone-well-70 text-dim hover:text-ink'
                )}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>{problems.length}</span>
              </button>

              {selectedMaskSignal && (
                <Button variant="ghost" size="sm" onClick={handleArmSelectedStamp}>
                  <Stamp className="h-3.5 w-3.5" />
                  <span>Arm Stamp</span>
                </Button>
              )}
            </div>
          }
          canvasOverlayExtra={
            <>
              {/* 1. Minimal Pannable / Zoomable Live Preview Slate */}
              <GraphCanvasSlate
                open={isSlateOpen('preview')}
                storageKey="mapGen.nodePreview.v3"
                title={`Preview · ${previewNodeLabel}`}
                tag={previewMode === 'output' ? 'OUT' : 'NODE'}
                defaultCorner="top-right"
                defaultWidth={340}
                defaultHeight={320}
                onClose={() => toggleSlate('preview')}
                actions={
                  <div className="flex items-center gap-1">
                    <FieldViewPicker
                      map={previewMap}
                      value={previewField}
                      onChange={setPreviewField}
                      noneLabel="Map"
                    />
                    <Segmented
                      value={previewMode}
                      onChange={(v) => setPreviewMode(v as 'selected' | 'output')}
                      options={[
                        { value: 'selected', label: 'Node' },
                        { value: 'output', label: 'Out' }
                      ]}
                    />
                    <button
                      type="button"
                      onClick={fitPreview}
                      title="Fit preview"
                      className="inline-flex h-5 w-5 items-center justify-center text-dim hover:text-ink cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" />
                    </button>
                  </div>
                }
              >
                  <div className="flex h-full min-h-[220px] flex-col">
                    <div
                      ref={previewViewportRef}
                      onPointerDown={handlePreviewPointerDown}
                      onPointerMove={handlePreviewPointerMove}
                      onPointerUp={handlePreviewPointerUp}
                      onPointerCancel={handlePreviewPointerUp}
                      className={cn(
                        'relative flex-1 overflow-hidden bg-bg/95',
                        panning ? 'cursor-grabbing' : 'cursor-grab'
                      )}
                    >
                      <div
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        style={{
                          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})`,
                          transformOrigin: 'center center'
                        }}
                      >
                        <canvas
                          ref={previewCanvasRef}
                          onMouseMove={handlePreviewHover}
                          onMouseLeave={() => setHoveredRoom(null)}
                          className="pointer-events-auto border border-line/50 shadow-lg"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      </div>

                      <div className="pointer-events-none absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-2 text-[9.5px] font-mono text-dim">
                        <span className="truncate bg-bg/85 px-1.5 py-0.5 border border-line/40">
                          {hoveredRoom ? `Room #${hoveredRoom.id} (${hoveredRoom.label ?? hoveredRoom.tags[0] ?? 'room'})` : previewSummary || 'Ready'}
                        </span>
                        <span className="shrink-0 bg-bg/85 px-1.5 py-0.5 border border-line/40">
                          {Math.round(cam.zoom * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </GraphCanvasSlate>

              {/* 2. Schema-Driven Node Inspector Slate */}
              <GraphCanvasSlate
                open={isSlateOpen('inspector')}
                storageKey="mapGen.nodeInspector.v2"
                title={selectedDef?.label ?? 'Node Inspector'}
                tag={selectedDef?.group?.slice(0, 4).toUpperCase() ?? 'INSPECT'}
                padded
                defaultCorner="bottom-left"
                defaultWidth={340}
                defaultHeight={420}
                onClose={() => toggleSlate('inspector')}
                actions={
                  selectedDef ? (
                    <button
                      type="button"
                      onClick={keepSelectedNodeDefaults}
                      title="Save current node values as default for new nodes of this type"
                      className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
                    >
                      <Pin className="h-2.5 w-2.5" />
                      <span>Keep</span>
                    </button>
                  ) : null
                }
              >
                  {selected ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-[10.5px] leading-snug text-dim">{selected.def.description}</p>

                      <ExtensionSchemaInspector fields={selected.fields} values={selected.values} onChange={selected.patch} onReset={selected.reset} />

                      {SelectedInspector && (
                        <div className="border-t border-line/40 pt-2">
                          <SelectedInspector params={selected.node.params} onPatch={selected.patch} />
                        </div>
                      )}

                      {selectedMaskSignal && (
                        <div className="border-t border-line/40 pt-2">
                          <Button variant="primary" size="sm" onClick={handleArmSelectedStamp} className="w-full justify-center">
                            <Stamp className="h-3.5 w-3.5" />
                            <span>Arm as Paint Stamp</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-dim">
                      Select any node in the graph to inspect its parameters, or right-click the canvas to add nodes.
                    </div>
                  )}
                </GraphCanvasSlate>

              {/* 3. Visual Recipes Gallery Slate */}
              <GraphCanvasSlate
                open={isSlateOpen('recipes')}
                storageKey="mapGen.recipes.v3"
                title="Map Recipes"
                tag={`${allRecipes.length}`}
                padded
                defaultCorner="top-left"
                defaultWidth={320}
                defaultHeight={520}
                onClose={() => toggleSlate('recipes')}
              >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={recipeNameDraft}
                        onChange={(e) => setRecipeNameDraft(e.target.value)}
                        placeholder="Save current graph as…"
                        className="h-7 flex-1 text-[11px]"
                      />
                      <Button variant="primary" size="sm" onClick={handleSaveRecipe} title="Save recipe to vault">
                        <Save className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <RecipeGallery
                      recipes={allRecipes}
                      activeId={activeRecipeId}
                      onPick={loadRecipe}
                      onCopyDsl={(rec) => void handleCopyRecipe(rec)}
                      onDelete={(id) => void handleDeleteRecipe(id)}
                    />
                  </div>
                </GraphCanvasSlate>

              {/* 4. Graph Problems Slate */}
              <GraphCanvasSlate
                open={isSlateOpen('problems')}
                storageKey="mapGen.problems.v2"
                title="Graph Problems"
                tag={`${problems.length}`}
                padded
                defaultCorner="bottom-right"
                defaultWidth={460}
                defaultHeight={200}
                onClose={() => toggleSlate('problems')}
              >
                <GraphProblemsPanel problems={problems} selectedNodeId={selectedNodeId} onSelectNode={setSelectedNodeId} onFix={applyFix} />
              </GraphCanvasSlate>
            </>
          }
        />
      </GraphSlateStackProvider>
      </div>
    </div>
    </MaterialTilesContext.Provider>
  )
}
