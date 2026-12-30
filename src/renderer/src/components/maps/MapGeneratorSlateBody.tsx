import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import {
  AlertTriangle,
  BookMarked,
  Eraser,
  Eye,
  ListTree,
  LoaderCircle,
  Maximize2,
  Pause,
  Pin,
  Play,
  Sliders,
  Sparkles,
  Square,
  Stamp,
  Trash2
} from 'lucide-react'
import type { Tileset } from '@shared/maps'
import {
  binaryOf,
  isDungeonMap,
  pickRoomAtCanvas
} from 'agent_map_gen'
import { blockingTileCodes, mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { drawnTerrains } from '@shared/mapGen/writeMap'
import { pictureBlendTable } from '@shared/tilesetBlend'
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
  type GivenMap,
  type GraphValue,
  type GridSize,
  type MapValue,
  type ShapeItem,
  newSeed
} from '@shared/graphTypes'
import { draftDimensions } from '@shared/mapGen/boundedCache'
import { useMapGenRun } from './generator/useMapGenRun'
import { useMapGenPerfSettings } from './generator/mapGenPerfSettings'
import { RecipeGallery } from './generator/RecipeGallery'
import { cn } from '../../lib/cn'
import { useUndoableState } from '../../lib/commandHistory'
import { useExtensions } from '../../lib/useExtensions'
import { useViewPlace } from '../../lib/viewPlace'
import { useUnsaved } from '../../lib/useUnsaved'
import { changedFromRecipe } from './generator/mapRecipeDraft'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { ANY_STATE, RUN_BOARD_KEY } from '../../store/keybinds'
import { failed } from '../../lib/notify'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { Button, Segmented, SplitButton, VectorField, confirmDelete, type MenuItem } from '../ui'
import { MAP_SIDE_MAX, MAP_SIDE_MIN } from '@shared/mapLayers/mapSide'
import { MAP_GRAPH_KINDS, recipeUseOf } from './generator/recipeUse'
import { MapGraphKindBadge } from './generator/RecipeUseMark'
import { ExtensionSchemaInspector } from '../canvasEditor'
import {
  GRAPH_PROPERTY_DRAG,
  GraphCanvasSlate,
  GraphProblemsPanel,
  GraphPropertiesPanel,
  GraphSlateStackProvider,
  NodeGraphEditor,
  propertyTypeChoices,
  SlateToggleButton,
  useGraphDocEditor
} from '../nodeGraph'
import { StudioHeader } from '../studio/StudioHeader'
import { MapBusyOverlay } from './studio/MapBusyOverlay'
import { tagSuggestions } from '../studio/tagCounts'
import type { ActiveTerrainStamp } from './tools/MapStudioTool'
import { mapGenInspectorRegistry } from './generator/inspectors/registry'
import { checksGiven, mapGenGraphCheckRegistry } from './generator/problems'
import { useMapTileFacts } from './generator/useMapTileFacts'
import { MaterialTilesContext } from './generator/materials/MaterialTilesContext'
import { drawMaterialTiles, materialCellPx } from './generator/materials/drawMaterialTiles'
import type { PreviewCamera } from './generator/previewWindow'
import { useElementSize } from '../../lib/useElementSize'
import { loadImageCached } from './TilesetTileThumb'
import { assetUrl, useAsset, useData } from '../../store/data'
import { useApp } from '../../store/app'
import { engine } from '../../lib/ipc'
import { renderValueToCanvas } from './generator/renderSignalToCanvas'
import { FieldViewPicker } from './generator/FieldViewPicker'
import { NODE_PICTURE_HEIGHT, NodeBackdrop, NodePicture, isSpatial } from './generator/NodeLook'
import { graphAtSize, type MapGraph, type MapGraphNode } from '@shared/mapGen/nodes/graph'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../store/mapGraphs'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import { recipeOf, type MapGenRecipe } from '@shared/mapGen/recipeParts'
import { mapRecipeRegistry } from '@shared/extensions/mapGen/recipes'
import '@shared/mapGen'
import './generator/inspectors/builtins'
import './generator/mapNodes/portEditors'
import '../canvasEditor/PictureParamControl'

/** What the generator hands over to put on a map: the graph, run there a batch of chunks at a time (and kept on the Blueprint so the same Map can be made again from it). */
export interface GeneratedGraph {
  graph: MapGraph
}

type StudioSlateId = 'preview' | 'inspector' | 'recipes' | 'problems' | 'properties'

/** A node that draws a picture of its output gets a taller body for it. */
const mapNodeBody = (def: GraphNodeSpec, run: GraphNodeRun | undefined) =>
  def.look?.picture && isSpatial(run?.outputs[def.look.picture]) ? { bodyHeight: NODE_PICTURE_HEIGHT, bodyFlush: true } : { bodyHeight: 28 }

/** The graph run at the size of the map it is for: its entry's Map Size and its own size (unchanged with no map, or a graph with no entry). */
const sizedTo = (graph: MapGraph, size: { width: number; height: number } | undefined): MapGraph => (size ? graphAtSize(graph, size) : graph)

/** How far the preview zooms: in, out (further for a map that needs it to fit), and in when fitting a small map. */
const PREVIEW_MAX_ZOOM = 16
const PREVIEW_MIN_ZOOM = 0.2
const PREVIEW_FIT_MAX_ZOOM = 8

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
  applyLabel = 'Place on map',
  onGenerate,
  onGenerateClear,
  onArmStamp,
  onStamp,
  onRecipeSaved,
  onGraph,
  onClose,
  backLabel = 'Map',
  backTitle = 'Return to Map Editor',
  given,
  work,
  subject,
  mapSize,
  onMapSize,
  workKey,
  openedFrom,
  onDiscard
}: {
  activeTileset?: Tileset | null
  initialRecipeId?: string
  initialGraph?: MapGraph
  applyLabel?: string
  onGenerate: (config: GeneratedGraph) => Promise<void>
  /** Given, Apply and clear puts the result on the map with everything else on it cleared. */
  onGenerateClear?: (config: GeneratedGraph) => Promise<void>
  onArmStamp: (stamp: ActiveTerrainStamp) => void
  /** Given, Stamp hands the result over to be stamped onto the map where you click. */
  onStamp?: (config: GeneratedGraph) => Promise<void>
  /** Fired whenever the graph is saved/updated as a vault recipe so host studios keep it across reopens. */
  onRecipeSaved?: (saved: MapGraph) => void
  /** Told of the graph as it changes. */
  onGraph?: (graph: MapGraph) => void
  onClose?: () => void
  /** What the button that closes it says. */
  backLabel?: string
  backTitle?: string
  /** What a graph that changes a map is given: the open map's made Map, read an area at a time. */
  given?: GivenMap
  /** The work on the map it generates for, shown in its bar (`StudioWork`). */
  work?: ReactNode
  /** The map it generates for, so its runs show as work on that map. */
  subject?: string
  /** The size set on the map it generates for: every graph it opens runs at it. */
  mapSize?: { width: number; height: number }
  /** The Map Size was changed here: the map's size follows. */
  onMapSize?: (size: { width: number; height: number }) => void
  /** Names its unsaved changes for its host, which asks about them before closing it (`leaveKey`). */
  workKey?: string
  /** The graph as it was first opened, when `initialGraph` was changed since. */
  openedFrom?: MapGraph
  /** Its unsaved changes were let go. */
  onDiscard?: () => void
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
    () => initialRecipeId ?? initialGraph?.id ?? builtinRecipes[0]?.id ?? 'builtin:overworld:stamped'
  )
  const [graph, setGraph, graphHistory] = useUndoableState<MapGraph>('map-generator', () => {
    if (initialGraph) return sizedTo(cloneGraph(initialGraph), mapSize)
    const first = builtinRecipes[0]
    return first
      ? sizedTo({ ...cloneGraph(first.graph), seed: newSeed() }, mapSize)
      : { id: 'custom', name: 'Custom Graph', width: mapSize?.width ?? 200, height: mapSize?.height ?? 200, seed: newSeed(), nodes: [], edges: [] }
  })
  useEffect(() => onGraph?.(graph), [graph, onGraph])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() => graph.nodes[1]?.id ?? graph.nodes[0]?.id ?? null)
  const [openSlates, setOpenSlates] = useState<StudioSlateId[]>(['preview', 'inspector'])
  const [previewMode, setPreviewMode] = useState<'selected' | 'output'>('output')
  const [previewField, setPreviewField] = useState<string | null>(null)
  /** Starts at 1 so the initial graph lays out cleanly by real node sizes, and increments on recipe load. */
  const [layoutKey, setLayoutKey] = useState(1)
  const layoutPendingRef = useRef(false)
  const [busy, setBusy] = useState(false)

  // Derive canonical target dimensions from the entry node's `size` input (single source of truth)
  const rootSize = useMemo(() => {
    const root = graph.nodes.find((n) => mapNodeRegistry.get(n.kind)?.isEntry)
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

  // A graph with no starting node has no Map Size to tell of.
  const setsSize = recipeUseOf(graph) === 'make' && graph.nodes.some((n) => mapNodeRegistry.get(n.kind)?.isEntry)
  useEffect(() => {
    if (setsSize && mapSize && (rootSize.width !== mapSize.width || rootSize.height !== mapSize.height)) onMapSize?.(rootSize)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change made here is told
  }, [rootSize.width, rootSize.height])

  const isSlateOpen = (id: StudioSlateId) => openSlates.includes(id)
  const toggleSlate = (id: StudioSlateId) =>
    setOpenSlates((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]))

  // Off-thread worker runner with bounded memory cache & zero-retention teardown on unmount
  const perf = useMapGenPerfSettings()
  const [previewQuality, setPreviewQuality] = useViewPlace<'draft' | 'full'>('mapGenerator.previewQuality', 'full')
  const [liveEval, setLiveEval] = useViewPlace('mapGenerator.live', true)
  const [cam, setCam] = useState<PreviewCamera>({ x: 0, y: 0, zoom: 1 })
  // The preview's elements come and go with its slate: what is drawn and listened for follows them.
  const [previewEl, setPreviewEl] = useState<HTMLDivElement | null>(null)
  const [previewCanvas, setPreviewCanvas] = useState<HTMLCanvasElement | null>(null)
  const viewport = useElementSize<HTMLDivElement>()
  const setPreviewViewport = useCallback(
    (el: HTMLDivElement | null) => {
      setPreviewEl(el)
      viewport.ref(el)
    },
    [viewport.ref]
  )
  // Only a graph that changes a map is given one, and runs at its size; one that makes a map runs at its own.
  const changes = recipeUseOf(graph) === 'change'
  const givenHere = changes ? given : undefined
  const mapFrame = givenHere ?? graph
  // A node with a Size of its own is shown at that size, all of it.
  const [ownFrame, setOwnFrame] = useState<GridSize | null>(null)
  const frame = ownFrame ?? mapFrame
  const cellPx = materialCellPx(frame.width, frame.height)
  const workSubject = subject ?? 'map-generator'
  // Preview evaluation depends strictly on graph inputs/settings and explicit Draft/Full mode — NEVER on preview
  // camera pan/zoom, slate open/close/resize, or which node is selected.
  const draft = previewQuality === 'draft' || mapFrame.width * mapFrame.height > perf.autoPauseCells
  const preview = useMapGenRun(graph, {
    maxSide: draft ? perf.draftMaxSide : undefined,
    ...(givenHere ? { givenMap: givenHere } : {}),
    live: liveEval,
    keepIds: selectedNodeId ? [selectedNodeId] : [],
    runKey: { id: RUN_BOARD_KEY, state: ANY_STATE },
    subject: workSubject
  })
  const { run: evalResult, ranOver, running: evaluating, stale, cacheBytes } = preview
  /** Where the latest run sits in the map's frame: its window, or all of it. */
  const placed = ranOver && !ownFrame
    ? { left: ranOver.column * cellPx, top: ranOver.row * cellPx, width: ranOver.columns * cellPx, height: ranOver.rows * cellPx }
    : { left: 0, top: 0, width: frame.width * cellPx, height: frame.height * cellPx }

  useEffect(() => {
    if (!evalResult || !layoutPendingRef.current) return
    layoutPendingRef.current = false
    setLayoutKey((k) => k + 1)
  }, [evalResult])

  const effectiveDraft = useMemo(
    () => (draft ? draftDimensions(frame.width, frame.height, perf.draftMaxSide) : { width: frame.width, height: frame.height, scaled: false }),
    [draft, frame.width, frame.height, perf.draftMaxSide]
  )

  // A canvas gone from the screen gives its memory back.
  useEffect(
    () => () => {
      if (previewCanvas) previewCanvas.width = previewCanvas.height = 0
    },
    [previewCanvas]
  )

  const triggerManualRun = preview.runNow

  const handleStopRun = useCallback(() => {
    preview.stop()
    toast.info('Stopped map evaluation and freed worker memory')
  }, [preview])

  const handleClearCache = useCallback(() => {
    preview.clearCache()
    toast.info('Cleared map generator cache')
  }, [preview])

  // Pan & zoom live preview canvas state
  const stageRef = useRef<HTMLDivElement>(null)
  const previewMapRef = useRef<MapValue | null>(null)
  const [hoveredRoom, setHoveredRoom] = useState<ShapeItem | null>(null)
  const [previewSummary, setPreviewSummary] = useState('')
  const [panning, setPanning] = useState(false)
  const panDragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null)
  const onStage = viewport.width > 0 && viewport.height > 0
  /** The zoom the whole map fits the preview at. */
  const fitZoom = Math.min(PREVIEW_FIT_MAX_ZOOM, Math.max(120, viewport.width - 28) / (frame.width * cellPx), Math.max(120, viewport.height - 28) / (frame.height * cellPx))
  /** The furthest out the preview goes: far enough to see all of a map of any size. */
  const minZoom = Math.min(PREVIEW_MIN_ZOOM, fitZoom)
  const fitPreview = () => setCam({ x: 0, y: 0, zoom: fitZoom })

  // All of the map is shown when the preview opens and whenever the map becomes another size.
  useEffect(() => {
    if (onStage) fitPreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resizing the preview's slate keeps the camera
  }, [onStage, frame.width, frame.height])

  useEffect(() => {
    const vp = previewEl
    if (!vp) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = vp.getBoundingClientRect()
      const cx = e.clientX - (rect.left + rect.width / 2)
      const cy = e.clientY - (rect.top + rect.height / 2)
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
      setCam((prev) => {
        const nextZoom = Math.min(PREVIEW_MAX_ZOOM, Math.max(minZoom, prev.zoom * factor))
        const ratio = nextZoom / prev.zoom
        return {
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
          zoom: nextZoom
        }
      })
    }
    vp.addEventListener('wheel', onWheel, { passive: false })
    return () => vp.removeEventListener('wheel', onWheel)
  }, [previewEl, minZoom])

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
  const own = previewNodeId ? evalResult?.nodes.get(previewNodeId)?.own : undefined
  const ownWidth = own?.full?.width ?? own?.width ?? 0
  const ownHeight = own?.full?.height ?? own?.height ?? 0
  useEffect(() => {
    if (evalResult) setOwnFrame(ownWidth && ownHeight ? { width: ownWidth, height: ownHeight } : null)
  }, [evalResult, ownWidth, ownHeight])
  const previewMap = previewValue?.kind === 'map' ? previewValue.map : null
  /** Why the preview shows nothing: the first thing a node of the latest run said was wrong. */
  const previewIssue = useMemo(() => (evalResult && !previewValue ? [...evalResult.nodes.values()].flatMap((n) => n.issues)[0] : undefined), [evalResult, previewValue])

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
  const blockingMaterials = useMemo(() => blockingTileCodes(materials), [materials])
  const goBetween = outputNode?.params.goBetween === true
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
  const tilesetAsset = useAsset(effectiveTileset?.image ?? '')
  const tilesetAtlas = tilesetAsset?.atlas
  const terrainOf = useMemo(() => drawnTerrains(materials, tilesetAtlas, wangTerrains), [materials, tilesetAtlas, wangTerrains])
  const blendTableOf = useMemo(() => pictureBlendTable(tilesetAtlas), [tilesetAtlas])
  const materialTiles = useMemo(
    () => ({ tileset: effectiveTileset, blend: tilesetAtlas?.blend ?? null, terrainOf }),
    [effectiveTileset, tilesetAtlas, terrainOf]
  )
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''

  useEffect(() => {
    const canvas = previewCanvas
    if (!canvas) return
    const runPx = ranOver ? cellPx : undefined
    const summary = renderValueToCanvas(canvas, previewValue, previewField, undefined, runPx)
    setPreviewSummary(previewValue ? summary : (previewIssue ?? summary))
    previewMapRef.current = previewMap && !previewField && isDungeonMap(previewMap) ? previewMap : null
    setHoveredRoom(null)
    const tileset = effectiveTileset
    if (!previewMap || !previewMap.tiles.some((c) => c !== 0) || previewField || !tileset || !tilesetUrl) return
    let alive = true
    const release = loadImageCached(tilesetUrl, (img) => {
      if (!alive) return
      setPreviewSummary(drawMaterialTiles(canvas, previewMap, tileset, img, blendTableOf, terrainOf, blockingMaterials, goBetween, runPx))
    })
    return () => {
      alive = false
      release()
    }
  }, [previewCanvas, previewValue, previewIssue, previewMap, previewField, ranOver, cellPx, effectiveTileset, tilesetUrl, blendTableOf, terrainOf, blockingMaterials, goBetween])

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
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }

  const handlePreviewHover = (e: MouseEvent<HTMLCanvasElement>) => {
    if (panDragRef.current) return
    const canvas = previewCanvas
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
    preview.clearCache()
    fitPreview()
    const cloned = sizedTo({ ...cloneGraph(rec.graph), seed: graph.seed || newSeed() }, mapSize)
    setGraph(cloned)
    layoutPendingRef.current = rec.builtin === true
    const pickId = cloned.nodes.find((n) => !mapNodeRegistry.get(n.kind)?.isEntry)?.id ?? cloned.nodes[0]?.id ?? null
    setSelectedNodeId(pickId)
  }

  const mapChecks = useExtensions(mapGenGraphCheckRegistry)
  const tileFacts = useMapTileFacts(graph, evalResult)
  const graphChecks = useMemo(() => checksGiven(mapChecks, tileFacts), [mapChecks, tileFacts])
  const [revealedProperty, setRevealedProperty] = useState<string | null>(null)
  const revealProperty = useCallback((id: string) => {
    setRevealedProperty(id)
    setOpenSlates((prev) => (prev.includes('properties') ? prev : [...prev, 'properties']))
  }, [])
  const { editorProps, problems, applyFix, typesLine, selected, placeProperty } = useGraphDocEditor<MapGraphNode, MapGraph>({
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
    bodyOf: mapNodeBody,
    onPropertyMade: revealProperty
  })
  const problemErrors = problems.filter((p) => p.severity === 'error').length
  const propertyDrops = useMemo(() => [{ type: GRAPH_PROPERTY_DRAG, drop: (id: string, at: { x: number; y: number }) => void placeProperty(id, at) }], [placeProperty])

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

  const savedActive = savedGraphs.find((g) => g.id === activeRecipeId) ?? (graph.id ? savedGraphs.find((g) => g.id === graph.id) ?? null : null)
  const builtinActive = builtinRecipes.find((r) => r.id === activeRecipeId) ?? null
  const recipeTagSuggestions = useMemo(() => tagSuggestions(allRecipes), [allRecipes])
  const [savingRecipe, setSavingRecipe] = useState(false)

  const syncSavedGraph = (saved: MapGraph, label: string) => {
    setActiveRecipeId(saved.id)
    setGraph(
      (prev) => ({
        ...prev,
        id: saved.id,
        name: saved.name,
        description: saved.description,
        tags: saved.tags,
        updatedAt: saved.updatedAt
      }),
      label
    )
    onRecipeSaved?.(saved)
  }

  /** What a new recipe made from the graph is called unless the user names it. */
  const newRecipeName = savedActive
    ? graph.name.trim() && graph.name.trim() !== savedActive.name
      ? graph.name.trim()
      : `${savedActive.name} (Copy)`
    : builtinActive
      ? graph.name.trim() && graph.name.trim() !== builtinActive.name
        ? graph.name.trim()
        : `${builtinActive.name} (Copy)`
      : graph.name.trim() || 'New Recipe'

  // Unsaved: changed both from what was opened and from the recipe of its id (a recipe loaded or saved since).
  const [opened, setOpened] = useState<MapGraph | null>(() => openedFrom ?? initialGraph ?? null)
  const unsaved = useMemo(
    () => changedFromRecipe(graph, opened ? [opened] : []) && changedFromRecipe(graph, allRecipes.map((r) => r.graph)),
    [graph, opened, allRecipes]
  )
  const { hold, leave } = useUnsaved(
    {
      name: graph.name || 'Map recipe',
      unsaved,
      partOf: savedActive ? [{ kind: 'mapgraph', id: savedActive.id }] : undefined,
      save: () => (savedActive ? handleUpdateRecipe() : handleSaveRecipeCopy(newRecipeName)),
      discard: () => {
        setOpened(graph)
        onDiscard?.()
      }
    },
    workKey
  )
  const unsavedNow = useRef(unsaved)
  unsavedNow.current = unsaved

  /** Saves the graph as a new recipe; false when it could not. */
  const handleSaveRecipeCopy = async (rawName: string): Promise<boolean> => {
    const name = rawName.trim() || `${graph.name || 'Recipe'} (Copy)`
    setSavingRecipe(true)
    try {
      const saved = await saveMapGraph({ ...cloneGraph(graph), id: '', name })
      syncSavedGraph(saved, `Save recipe "${saved.name}"`)
      toast.success('Saved New Recipe', `"${saved.name}" saved to vault`)
      return true
    } catch (err) {
      failed('Could not save the map recipe')(err)
      return false
    } finally {
      setSavingRecipe(false)
    }
  }

  /** Saves the graph over its recipe; false when it could not. */
  const handleUpdateRecipe = async (): Promise<boolean> => {
    if (!savedActive) return false
    const nextName = graph.name.trim() || savedActive.name
    setSavingRecipe(true)
    try {
      const saved = await saveMapGraph({ ...cloneGraph(graph), id: savedActive.id, name: nextName })
      syncSavedGraph(saved, `Overwrite recipe "${saved.name}"`)
      toast.success('Recipe Updated', `Overwrote "${saved.name}" in vault`)
      return true
    } catch (err) {
      failed('Could not update the map recipe')(err)
      return false
    } finally {
      setSavingRecipe(false)
    }
  }

  const handleDeleteRecipe = async (id: string) => {
    await removeMapGraph(id)
    // The one open here was deleted on purpose: leaving it as it is asks nothing.
    if (id === graph.id) setOpened(graph)
    toast.info('Deleted saved recipe')
  }

  const handleExportRecipe = async () => {
    try {
      const nextName = graph.name.trim() || savedActive?.name || 'Map Recipe'
      const target = savedActive
        ? await saveMapGraph({ ...cloneGraph(graph), id: savedActive.id, name: nextName })
        : await saveMapGraph({ ...cloneGraph(graph), id: '', name: nextName })
      syncSavedGraph(target, `Save recipe "${target.name}"`)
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
            preview.clearCache()
            setGraph(sizedTo(cloneGraph(loaded), mapSize))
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

  /** The ways to put the result on the map: the first is the button, all of them its menu. */
  const applyItems: MenuItem[] = [
    { label: busy ? 'Applying…' : applyLabel, icon: <Sparkles className="h-3.5 w-3.5" />, hint: 'Put it on the map, keeping what is already there', onSelect: () => void runAndSend(onGenerate) },
    ...(onGenerateClear
      ? [{ label: 'Apply and clear', icon: <Eraser className="h-3.5 w-3.5" />, hint: 'Put it on this map layer with everything else on the layer cleared', onSelect: () => void runAndSend(onGenerateClear) }]
      : []),
    ...(onStamp
      ? [{ label: `Stamp ${rootSize.width}×${rootSize.height}`, icon: <Stamp className="h-3.5 w-3.5" />, hint: 'Stamp it onto the map at the size set: click where it goes', onSelect: () => void runAndSend(onStamp) }]
      : [])
  ]

  // The graph goes to the map, where it runs into the stored map a batch of chunks at a time.
  const runAndSend = async (send: (config: GeneratedGraph) => Promise<void>) => {
    setBusy(true)
    // The map it goes to keeps the graph, so closing this when it is done loses nothing.
    hold(false)
    try {
      await send({ graph: cloneGraph(graph) })
    } catch (err) {
      failed('Could not apply map')(err)
    } finally {
      setBusy(false)
      hold(unsavedNow.current)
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
    <div ref={stageRef} className="relative flex h-full w-full flex-col overflow-hidden bg-bg select-none">
      {!subject && (
        <MapBusyOverlay
          mapId={workSubject}
          mapName={graph.name || 'Map Generator'}
          heading={`Processing ${graph.name || 'Map Generator'}`}
        />
      )}
      <StudioHeader
        className={MAP_GRAPH_KINDS[changes ? 'change' : 'make'].topBar}
        onBack={onClose ? () => leave(onClose) : undefined}
        backLabel={backLabel}
        backTitle={backTitle}
        lead={<MapGraphKindBadge use={changes ? 'change' : 'make'} />}
        name={graph.name}
        onRename={(name) => setGraph((prev) => ({ ...prev, name }), 'Rename recipe')}
        tags={graph.tags ?? []}
        onTags={(tags) => setGraph((prev) => ({ ...prev, tags: tags.length ? tags : undefined }), 'Tag recipe')}
        tagSuggestions={recipeTagSuggestions}
        description={graph.description}
        onDescription={(description) => setGraph((prev) => ({ ...prev, description: description || undefined }), 'Describe recipe', 'mapgen:description')}
        status={
          <span
            className={cn(
              'border px-1.5 py-0.5 font-label text-[9.5px] caps-8',
              savedActive ? 'border-accent/45 bg-accent/12 text-accent' : 'border-line/45 tone-well-70 text-dim'
            )}
            title={
              savedActive
                ? `Editing saved recipe "${savedActive.name}" — open Save to overwrite it or save as a new recipe`
                : builtinActive
                  ? 'Built-in preset — open Save As to save your own recipe'
                  : 'Unsaved graph — open Save As to save it as a recipe'
            }
          >
            {savedActive ? 'Saved' : builtinActive ? 'Built-in' : 'Unsaved'}
          </span>
        }
        save={{
          current: savedActive?.name ?? builtinActive?.name ?? graph.name,
          suggestedNewName: newRecipeName,
          canUpdate: savedActive !== null,
          isBuiltin: savedActive === null && builtinActive !== null,
          busy: savingRecipe || busy || evaluating,
          onUpdate: () => void handleUpdateRecipe(),
          onSaveCopy: (name) => void handleSaveRecipeCopy(name)
        }}
        portability={{
          onImport: handleOpenImport,
          importLabel: 'Import Map Recipe…',
          onExport: () => void handleExportRecipe(),
          exportLabel: 'Export Map Recipe…',
          onCopyRecipe: () => void handleCopyDsl(),
          copyRecipeLabel: 'Copy .maprecipe'
        }}
        onDelete={
          savedActive
            ? () =>
                confirmDelete(`Delete saved recipe "${savedActive.name}"?`, 'This saved map recipe will be removed from your vault.', async () => {
                  await handleDeleteRecipe(savedActive.id)
                })
            : undefined
        }
        deleteTitle={savedActive ? `Delete saved recipe "${savedActive.name}"` : undefined}
        editorControls={
          <>
            {changes ? (
              <span className="border border-tint-cyan/35 tone-well-70 px-1.5 py-0.5 font-data text-[10px] text-tint-cyan" title="Modifies an existing map of this size">
                Modifies {mapFrame.width}×{mapFrame.height}
              </span>
            ) : (
              <div title="Map size in tiles: Apply makes the map this size">
                <VectorField
                  dense
                  proportional
                  commitOnRelease
                  labels={['W', 'H']}
                  min={MAP_SIDE_MIN}
                  max={MAP_SIDE_MAX}
                  step={8}
                  value={[rootSize.width, rootSize.height]}
                  onChange={([w, h]) => setGraph((prev) => graphAtSize(prev, { width: Math.max(MAP_SIDE_MIN, Math.round(w)), height: Math.max(MAP_SIDE_MIN, Math.round(h)) }), 'Map size', 'map-size')}
                  className="w-48"
                />
              </div>
            )}

            {work}

            <Button
              size="sm"
              variant={draft ? 'secondary' : 'ghost'}
              onClick={() => setPreviewQuality(previewQuality === 'draft' ? 'full' : 'draft')}
              title={
                previewQuality === 'full' && draft
                  ? `Map exceeds ${perf.autoPauseCells} cells: showing Draft (${effectiveDraft.width}×${effectiveDraft.height} of ${rootSize.width}×${rootSize.height})`
                  : draft
                  ? `Draft preview (${effectiveDraft.width}×${effectiveDraft.height} of ${rootSize.width}×${rootSize.height}) — click for Full resolution`
                  : `Full preview (${rootSize.width}×${rootSize.height}) — click for fast Draft (≤${perf.draftMaxSide}px)`
              }
            >
              {draft ? (effectiveDraft.scaled ? `Draft ${effectiveDraft.width}×${effectiveDraft.height}` : 'Draft') : 'Full'}
            </Button>

            <Button
              size="sm"
              variant={liveEval ? 'secondary' : 'ghost'}
              icon={liveEval ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              onClick={() => setLiveEval(!liveEval)}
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

            <SplitButton title="Put it on the map" disabled={busy || evaluating || savingRecipe} items={applyItems} />
          </>
        }
      />

      <div className="relative min-h-0 flex-1">
      <GraphSlateStackProvider>
        <NodeGraphEditor
          editorId="map-generator-graph"
          {...editorProps}
          drops={propertyDrops}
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
              <SlateToggleButton icon={<Eye />} label="Preview" on={isSlateOpen('preview')} onClick={() => toggleSlate('preview')} />
              <SlateToggleButton icon={<Sliders />} label="Inspector" on={isSlateOpen('inspector')} onClick={() => toggleSlate('inspector')} />
              <SlateToggleButton icon={<ListTree />} label={`Properties${graph.properties?.length ? ` ${graph.properties.length}` : ''}`} on={isSlateOpen('properties')} onClick={() => toggleSlate('properties')} />
              <SlateToggleButton icon={<BookMarked />} label="Recipes" on={isSlateOpen('recipes')} onClick={() => toggleSlate('recipes')} />
              <SlateToggleButton
                icon={<AlertTriangle />}
                label={problems.length}
                on={isSlateOpen('problems')}
                warn={problemErrors > 0}
                title={problems.length ? `${problems.length} problem${problems.length === 1 ? '' : 's'} in this graph` : 'No problems'}
                onClick={() => toggleSlate('problems')}
              />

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
                      ref={setPreviewViewport}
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
                        <div className="relative shrink-0 border border-line/50 shadow-lg" style={{ width: frame.width * cellPx, height: frame.height * cellPx }}>
                          <canvas
                            ref={setPreviewCanvas}
                            onMouseMove={handlePreviewHover}
                            onMouseLeave={() => setHoveredRoom(null)}
                            className="pointer-events-auto absolute [image-rendering:pixelated]"
                            style={placed}
                          />
                        </div>
                      </div>

                      {evaluating && (
                        <span className="pointer-events-none absolute right-1.5 top-1.5 inline-flex items-center gap-1 border border-line/40 bg-bg/85 px-1.5 py-0.5 font-ui text-[9.5px] text-accent">
                          <LoaderCircle className="h-3 w-3 animate-spin" />
                          Updating
                        </span>
                      )}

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

              <GraphCanvasSlate
                open={isSlateOpen('properties')}
                storageKey="mapGen.properties.v1"
                title="Properties"
                tag={`${graph.properties?.length ?? 0}`}
                defaultCorner="top-left"
                defaultWidth={380}
                defaultHeight={520}
                onClose={() => toggleSlate('properties')}
              >
                <GraphPropertiesPanel graph={graph} reveal={revealedProperty} types={propertyTypeChoices(registeredNodes)} onChange={(properties) => setGraph((prev) => ({ ...prev, properties }), 'Change properties')} />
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
                <RecipeGallery
                  recipes={allRecipes}
                  activeId={activeRecipeId}
                  onPick={loadRecipe}
                  onCopyDsl={(rec) => void handleCopyRecipe(rec)}
                  onDelete={(id) => void handleDeleteRecipe(id)}
                />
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
