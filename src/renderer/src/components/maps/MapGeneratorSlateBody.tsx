import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  Plug,
  Wrench,
  Eye,
  Maximize2,
  Pin,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Stamp,
  Trash2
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
  ADDED_INPUTS_KEY,
  COLLAPSED_KEY,
  EXPOSED_PORTS_KEY,
  exposedPorts,
  EXPANDED_INPUTS_KEY,
  EXPANDED_OUTPUTS_KEY,
  inputParts,
  SETTINGS_OPEN_KEY,
  evaluateGraph,
  graphTypeRegistry,
  inlineKey,
  isGrid,
  nodeInputs,
  nodeOutputs,
  nodeParamFields,
  nodeParams,
  seedNumber,
  splitPort,
  valuePart,
  valueParts,
  type MapInputSpec,
  type MapNodeSpec,
  type GraphRun,
  type GraphRunCache,
  type GraphValue,
  type MapValue,
  type PortType,
  type ShapeItem
} from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { useUndoableState } from '../../lib/commandHistory'
import { useExtensions } from '../../lib/useExtensions'
import { useViewPlace } from '../../lib/viewPlace'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { BrowsePick, Button, Input, Segmented, VectorField, type MenuItem } from '../ui'
import { ExtensionSchemaInspector } from '../canvasEditor'
import {
  GraphCanvasSlate,
  GraphSlateStackProvider,
  NodeGraphEditor,
  useGraphClipboardProps,
  type GraphEdgeItem,
  type GraphNodeItem,
  type GraphPort,
  type GraphNodeTemplate,
  type GraphPortTone
} from '../nodeGraph'
import type { GenerateConfig } from './GenerateMapModal'
import type { ActiveTerrainStamp } from './MapInteractionOverlay'
import { mapGenInspectorRegistry } from './generator/inspectors/registry'
import { diagnoseMapGenGraph, mapGenGraphCheckRegistry, type MapGenGraphFix } from './generator/problems'
import { GraphProblemsPanel } from './generator/problems/GraphProblemsPanel'
import { MaterialTilesContext } from './generator/materials/MaterialTilesContext'
import { drawMaterialTiles } from './generator/materials/drawMaterialTiles'
import { loadImageCached } from './TilesetTileThumb'
import { assetUrl, useAsset } from '../../store/data'
import { renderValueToCanvas } from './generator/renderSignalToCanvas'
import { FieldViewPicker } from './generator/FieldViewPicker'
import { InlinePortEditor, hasPortEditor } from './generator/mapNodes/portEditors'
import { NODE_PICTURE_HEIGHT, NodeBackdrop, NodePicture, isSpatial } from './generator/NodeLook'
import { outputType, wireFit, wireTarget, type MapGraph, type MapGraphNode } from '@shared/mapGen/nodes/graph'
import { ensureMapGraphStoreLoaded, useMapGraphStore } from '../../store/mapGraphs'
import { mapGraphResult, outputNodeOf, type MapGraphResult } from '@shared/mapGen/nodes/result'
import { recipeOf, type MapGenRecipe } from '@shared/mapGen/recipeParts'
import { mapRecipeRegistry } from '@shared/extensions/mapGen/recipes'
import '@shared/mapGen'
import './generator/inspectors/builtins'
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

/** The port colour of a type, from its registration. */
const toneOf = (type: PortType | null | undefined): GraphPortTone => (graphTypeRegistry.get(type?.type ?? '')?.tone ?? 'default') as GraphPortTone

/** Width of a node whose inputs carry their own controls, so a control and an output share a row. */
const EDITOR_NODE_WIDTH = 340

/** An input the node shows only while its settings are unfolded or it is wired: one with a value of its own to fall back on. */
const isSetting = (spec: MapInputSpec) => spec.default !== undefined && spec.section !== undefined

const stringList = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [])

/** The value a node shows in the preview: its first output that gave one. */
function firstOutput(def: MapNodeSpec | undefined, params: Record<string, unknown>, outputs: Partial<Record<string, GraphValue>> | undefined) {
  if (!def || !outputs) return null
  for (const o of nodeOutputs(def, params)) if (outputs[o.id]) return outputs[o.id] ?? null
  return null
}

const runGraph = (graph: MapGraph, cache: GraphRunCache) =>
  evaluateGraph(graph, mapNodeRegistry, { width: graph.width, height: graph.height, seed: seedNumber(graph.seed) }, cache)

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
  onGenerate,
  onArmStamp,
  onClose
}: {
  activeTileset?: Tileset | null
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
        graph: g,
        builtin: false
      }))
    ],
    [builtinRecipes, savedGraphs]
  )

  const [activeRecipeId, setActiveRecipeId] = useState<string>(() => builtinRecipes[0]?.id ?? 'builtin:overworld:stamped')
  const [graph, setGraph, graphHistory] = useUndoableState<MapGraph>('map-generator', () => {
    const first = builtinRecipes[0]
    return first
      ? { ...cloneGraph(first.graph), seed: makeSeed() }
      : { id: 'custom', name: 'Custom Graph', width: 64, height: 64, seed: makeSeed(), nodes: [], edges: [] }
  })
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() => graph.nodes[1]?.id ?? graph.nodes[0]?.id ?? null)
  const [openSlates, setOpenSlates] = useState<StudioSlateId[]>(['preview', 'inspector'])
  const [previewMode, setPreviewMode] = useState<'selected' | 'output'>('output')
  const [previewField, setPreviewField] = useState<string | null>(null)
  /** Goes up when a built-in preset loads, so the editor lays it out by the nodes' real sizes. */
  const [layoutKey, setLayoutKey] = useState(0)
  const layoutPendingRef = useRef(false)
  const [seedHistory, setSeedHistory] = useState<string[]>([])
  const [recipeNameDraft, setRecipeNameDraft] = useState('')
  const [busy, setBusy] = useState(false)

  // Custom parsed .tsx Wangset for visual swatch preview in WangTerrainMapper
  const [customWang, setCustomWang] = useState<ParsedWangTileset | null>(null)

  const isSlateOpen = (id: StudioSlateId) => openSlates.includes(id)
  const toggleSlate = (id: StudioSlateId) =>
    setOpenSlates((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]))

  // Memoized graph evaluation cache
  const evalCacheRef = useRef<GraphRunCache>(new Map())
  const [evalResult, setEvalResult] = useState<GraphRun | null>(null)

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      void runGraph(graph, evalCacheRef.current)
        .then((res) => {
          if (cancelled) return
          setEvalResult(res)
          if (layoutPendingRef.current) {
            layoutPendingRef.current = false
            setLayoutKey((k) => k + 1)
          }
        })
        .catch((err) => {
          if (!cancelled) noteFailure('Map generator graph evaluation failed', err)
        })
    }, 90)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [graph])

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
  const terrainNames = customWang ? customWang.colors : WANG_TERRAIN_COLORS
  const terrainOf = useMemo(() => materialTerrains(materials, terrainNames, wangTerrains), [materials, terrainNames, wangTerrains])
  const blockingMaterials = useMemo(() => blockingTileCodes(materials), [materials])
  const materialTiles = useMemo(
    () => ({ tileset: activeTileset ?? null, customWang, setCustomWang, terrainOf, terrains: terrainNames }),
    [activeTileset, customWang, terrainOf, terrainNames]
  )
  const tilesetAsset = useAsset(activeTileset?.image ?? '')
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
    const tileset = activeTileset
    if (!previewMap || !previewMap.tiles.some((c) => c !== 0) || previewField || !tileset || !tilesetUrl) return
    let alive = true
    loadImageCached(tilesetUrl, (img) => {
      if (!alive) return
      setPreviewSummary(drawMaterialTiles(canvas, previewMap, tileset, img, terrainOf, blockingMaterials))
    })
    return () => {
      alive = false
    }
  }, [previewValue, previewMap, previewField, fitPreview, activeTileset, tilesetUrl, terrainOf, blockingMaterials])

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
    evalCacheRef.current.clear()
    hasAutoFitRef.current = false
    const cloned = cloneGraph(rec.graph)
    cloned.seed = graph.seed || makeSeed()
    setGraph(cloned)
    layoutPendingRef.current = rec.builtin === true
    const pickId = cloned.nodes.find((n) => n.kind !== 'root')?.id ?? cloned.nodes[0]?.id ?? null
    setSelectedNodeId(pickId)
  }

  const syncRootDimensions = (w: number, h: number) => {
    setGraph((prev) => ({
      ...prev,
      width: w,
      height: h,
      nodes: prev.nodes.map((n) => (mapNodeRegistry.get(n.kind)?.isEntry ? { ...n, params: { ...n.params, [inlineKey('size')]: [w, h] } } : n))
    }))
  }

  const rerollSeed = () => {
    setSeedHistory((prev) => [...prev.slice(-11), graph.seed])
    const nextSeed = makeSeed()
    setGraph((prev) => ({ ...prev, seed: nextSeed }))
  }

  const prevSeed = () => {
    if (!seedHistory.length) return
    const last = seedHistory[seedHistory.length - 1]
    setSeedHistory((prev) => prev.slice(0, -1))
    setGraph((prev) => ({ ...prev, seed: last }))
  }

  // Convert MapGenGraph -> NodeGraphEditor props
  const templates = useMemo<GraphNodeTemplate[]>(() => {
    const list = [...registeredNodes].sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
    return list.map((def) => ({
      kind: def.id,
      group: def.group ?? 'Nodes',
      label: def.label,
      description: def.description,
      tone: toneOf(def.outputs[0]?.type)
    }))
  }, [registeredNodes])

  /** Stores an input's inline value; the entry node's Size is the graph's own size too. */
  const setInline = useCallback((nodeId: string, portId: string, raw: unknown) => {
    setGraph((prev) => {
      const node = prev.nodes.find((n) => n.id === nodeId)
      const sizing = node && portId === 'size' && mapNodeRegistry.get(node.kind)?.isEntry && Array.isArray(raw)
      const [w, h] = sizing ? raw.map((v) => Math.round(Number(v))) : []
      return {
        ...prev,
        width: Number.isFinite(w) ? w : prev.width,
        height: Number.isFinite(h) ? h : prev.height,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, params: { ...n.params, [inlineKey(portId)]: raw } } : n))
      }
    })
  }, [])

  const editorNodes = useMemo<GraphNodeItem<MapGraphNode>[]>(() => {
    const added = (node: MapGraphNode) => new Set(stringList(node.params[ADDED_INPUTS_KEY]))
    /** What the wire into an input gave on the last run (its parts follow from it: a Map's channels). */
    const incoming = (node: MapGraphNode, portId: string): GraphValue | null => {
      const edge = graph.edges.find((e) => e.toNodeId === node.id && wireTarget(graph, e) === portId)
      if (!edge) return null
      const [port, part] = splitPort(edge.fromPort)
      const whole = evalResult?.nodes.get(edge.fromNodeId)?.outputs[port]
      return whole ? (part ? valuePart(whole, part) : whole) : null
    }
    /** The inputs with a wire into them or into one of their parts. */
    const wiredInto = (node: MapGraphNode) =>
      new Set(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => splitPort(wireTarget(graph, e) ?? '')[0]))
    const foldOpen = (node: MapGraphNode) => node.params[SETTINGS_OPEN_KEY] === true
    /** The node's own inputs, then its setting inputs: all of them when unfolded, else only the wired ones. */
    const inputPorts = (def: MapNodeSpec, node: MapGraphNode) => {
      const open = foldOpen(node)
      const wired = wiredInto(node)
      return nodeInputs(def, node.params).filter((p) => !isSetting(p) || open || wired.has(p.id))
    }
    const settingsFold = (def: MapNodeSpec, node: MapGraphNode) => {
      const settings = nodeInputs(def, node.params).filter(isSetting)
      if (!settings.length) return {}
      const shown = inputPorts(def, node)
      const shownIds = new Set(shown.map((p) => p.id))
      return {
        foldLabel: `Settings (${settings.length})`,
        foldAt: shown.filter((p) => !isSetting(p)).length,
        foldOpen: foldOpen(node),
        foldedInputs: settings.filter((p) => !shownIds.has(p.id)).map((p) => ({ id: p.id, label: p.label, hint: p.hint, tone: toneOf(p.type) }))
      }
    }
    /** Output rows: each port, then its parts when unfolded. Wired parts always stay listed so their wires stay put. */
    const outputRows = (def: MapNodeSpec, node: MapGraphNode, outputs: Partial<Record<string, GraphValue>> | undefined): GraphPort[] => {
      const expanded = new Set(stringList(node.params[EXPANDED_OUTPUTS_KEY]))
      return nodeOutputs(def, node.params).flatMap<GraphPort>((o) => {
        const value = outputs?.[o.id]
        const typeDef = graphTypeRegistry.get(o.type.type)
        const partIds = value
          ? valueParts(value).map((p) => p.id)
          : [...(typeDef?.parts ?? []), ...(typeDef?.reductions ?? []), ...(typeDef?.unfolds?.map((u) => u.id) ?? [])]
        const row: GraphPort = {
          id: o.id,
          label: o.label,
          hint: o.hint,
          tone: toneOf(outputType(graph, node.id, o.id, evalResult)),
          expandable: partIds.length > 0,
          expanded: expanded.has(o.id),
          // The Map Output's results are always the graph's outputs, so only other nodes' outputs can be exposed.
          exposed: def.isOutput ? undefined : exposedPorts(node.params).includes(o.id)
        }
        const wired = graph.edges
          .filter((e) => e.fromNodeId === node.id && splitPort(e.fromPort)[0] === o.id && splitPort(e.fromPort)[1])
          .map((e) => splitPort(e.fromPort)[1] as string)
        const parts = expanded.has(o.id) ? partIds : []
        if (!parts.length && !wired.length) return [row]
        return [
          row,
          ...[...new Set([...parts, ...wired])].map((part) => ({
            id: `${o.id}.${part}`,
            label: part,
            tone: toneOf(outputType(graph, node.id, `${o.id}.${part}`, evalResult)),
            child: true
          }))
        ]
      })
    }
    return graph.nodes.map((node) => {
      const def = mapNodeRegistry.get(node.kind)
      const run = evalResult?.nodes.get(node.id)
      const issue = run?.issues[0]
      const summary = def?.summarize?.(node.params, run?.outputs ?? null)
      // A node whose type is gone keeps the ports its wires use, so the wires stay visible until fixed.
      const wiredPorts = (ids: (string | undefined)[]) =>
        [...new Set(ids.filter((id): id is string => !!id))].map((id) => ({ id, label: id, tone: 'alert' as const }))
      return {
        id: node.id,
        title: node.label || def?.label || node.kind,
        subtitle: issue ? `Error: ${issue}` : summary || def?.group,
        badge: run ? `${Math.round(run.ms)}ms` : def?.group?.slice(0, 3).toUpperCase(),
        accentTone: issue || !def ? 'alert' : toneOf(def.outputs[0]?.type),
        x: node.x,
        y: node.y,
        isEntry: def?.isEntry,
        collapsed: node.params[COLLAPSED_KEY] === true,
        ...(def?.look?.picture && isSpatial(run?.outputs[def.look.picture])
          ? { bodyHeight: NODE_PICTURE_HEIGHT, bodyFlush: true }
          : { bodyHeight: 28 }),
        width: def && nodeInputs(def, node.params).some(hasPortEditor) ? EDITOR_NODE_WIDTH : undefined,
        inputs: def
          ? inputPorts(def, node).flatMap<GraphPort>((i) => {
              const parts = inputParts(i, incoming(node, i.id))
              const unfolded = new Set(stringList(node.params[EXPANDED_INPUTS_KEY])).has(i.id)
              const partWired = new Set(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort))
              // A wire into the whole input replaces its inline value, so its field goes (a part wire leaves the other parts).
              const wired = graph.edges.some((e) => e.toNodeId === node.id && wireTarget(graph, e) === i.id)
              const row: GraphPort = {
                id: i.id,
                label: i.label,
                hint: i.hint,
                section: i.section,
                tone: toneOf(i.type),
                removable: added(node).has(i.id),
                preset: i.default !== undefined || i.stored !== undefined || !!i.optional,
                exposed: exposedPorts(node.params).includes(i.id),
                expandable: parts.length > 0,
                expanded: unfolded,
                editor: hasPortEditor(i) && !wired ? (
                  <InlinePortEditor spec={i} value={node.params[inlineKey(i.id)]} onChange={(raw) => setInline(node.id, i.id, raw)} />
                ) : undefined
              }
              // Each part is its own socket: listed when unfolded, and always while wired so its wire stays put.
              const shown = parts.filter((p) => unfolded || partWired.has(p.id))
              return [row, ...shown.map((p) => ({ id: p.id, label: p.label, section: i.section, tone: toneOf(p.type), child: true }))]
            })
          : wiredPorts(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort)),
        addInputLabel: def?.variadic?.addLabel,
        ...(def ? settingsFold(def, node) : {}),
        outputs: def
          ? outputRows(def, node, run?.outputs)
          : wiredPorts(graph.edges.filter((e) => e.fromNodeId === node.id).map((e) => e.fromPort)),
        data: node
      }
    })
  }, [graph, evalResult, setInline])

  /** What a node took in and gives, by type: `A Biome · B Biome · T Color ▦ → Biome ▦` (▦ = per cell). */
  const typesLine = (node: MapGraphNode) => {
    const def = mapNodeRegistry.get(node.kind)
    if (!def) return ''
    const name = (t: PortType | null) => (t ? `${graphTypeRegistry.get(t.type)?.label ?? t.type}${t.rank === 'field' ? ' ▦' : ''}` : '?')
    const ins = nodeInputs(def, node.params).flatMap((spec) => {
      const wire = graph.edges.find((e) => e.toNodeId === node.id && wireTarget(graph, e) === spec.id)
      return wire ? [`${spec.label} ${name(outputType(graph, wire.fromNodeId, wire.fromPort, evalResult))}`] : []
    })
    const out = def.outputs[0] ? name(outputType(graph, node.id, def.outputs[0].id, evalResult)) : ''
    return `${ins.join(' · ') || 'Nothing wired'}${out ? ` → ${out}` : ''}`
  }

  const graphChecks = useExtensions(mapGenGraphCheckRegistry)
  const problems = useMemo(() => diagnoseMapGenGraph(graphChecks, graph, evalResult), [graphChecks, graph, evalResult])
  const problemErrors = problems.filter((p) => p.severity === 'error').length
  const applyFix = useCallback((fix: MapGenGraphFix) => setGraph((prev) => fix.apply(prev)), [])
  const patchNode = useCallback((nodeId: string, update: (n: MapGraphNode) => MapGraphNode) => {
    setGraph((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? update(n) : n)) }))
  }, [])
  const handleAddInput = useCallback(
    (nodeId: string) =>
      patchNode(nodeId, (n) => ({
        ...n,
        params: { ...n.params, [ADDED_INPUTS_KEY]: [...stringList(n.params[ADDED_INPUTS_KEY]), `in_${crypto.randomUUID().slice(0, 6)}`] }
      })),
    [patchNode]
  )
  const handleRemoveInput = useCallback((nodeId: string, portId: string) => {
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (n.id !== nodeId) return n
        const params = { ...n.params, [ADDED_INPUTS_KEY]: stringList(n.params[ADDED_INPUTS_KEY]).filter((id) => id !== portId) }
        delete params[inlineKey(portId)]
        return { ...n, params }
      }),
      edges: prev.edges.filter((e) => !(e.toNodeId === nodeId && splitPort(e.toPort ?? '')[0] === portId))
    }))
  }, [])
  const handleTogglePortExpand = useCallback(
    (nodeId: string, portId: string, side: 'in' | 'out') =>
      patchNode(nodeId, (n) => {
        const key = side === 'in' ? EXPANDED_INPUTS_KEY : EXPANDED_OUTPUTS_KEY
        const current = stringList(n.params[key])
        const next = current.includes(portId) ? current.filter((id) => id !== portId) : [...current, portId]
        return { ...n, params: { ...n.params, [key]: next } }
      }),
    [patchNode]
  )
  /** A wire may go into an input only when what the output gives reaches that input as something it can use. */
  const canConnect = useCallback(
    (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) =>
      wireFit(graph, fromNodeId, fromPort, toNodeId, toPort, evalResult) === null,
    [graph, evalResult]
  )
  const handleTogglePortExposed = useCallback(
    (nodeId: string, portId: string) =>
      patchNode(nodeId, (n) => {
        const current = exposedPorts(n.params)
        const next = current.includes(portId) ? current.filter((id) => id !== portId) : [...current, portId]
        return { ...n, params: { ...n.params, [EXPOSED_PORTS_KEY]: next } }
      }),
    [patchNode]
  )
  const handleSetCollapsed = useCallback((nodeIds: readonly string[], collapsed: boolean) => {
    const ids = new Set(nodeIds)
    setGraph((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (ids.has(n.id) ? { ...n, params: { ...n.params, [COLLAPSED_KEY]: collapsed } } : n)) }))
  }, [])
  const handleToggleSettings = useCallback(
    (nodeId: string) => patchNode(nodeId, (n) => ({ ...n, params: { ...n.params, [SETTINGS_OPEN_KEY]: n.params[SETTINGS_OPEN_KEY] !== true } })),
    [patchNode]
  )
  const nodeMenuItems = useCallback(
    (item: GraphNodeItem<MapGraphNode>): MenuItem[] => {
      const fixes: MenuItem[] = problems
        .filter((p) => p.nodeId === item.id)
        .flatMap((p) => p.fixes ?? [])
        .map((fix) => ({ label: fix.label, icon: <Wrench className="h-3 w-3" />, onSelect: () => applyFix(fix) }))
      if (!item.foldLabel) return fixes
      return [
        ...fixes,
        {
          label: item.foldOpen ? 'Hide unwired setting inputs' : 'Show settings as inputs',
          icon: <Plug className="h-3 w-3" />,
          onSelect: () => handleToggleSettings(item.id)
        }
      ]
    },
    [problems, applyFix, handleToggleSettings]
  )

  const editorEdges = useMemo<GraphEdgeItem[]>(() => {
    return graph.edges.map((e) => ({
      id: e.id,
      fromNodeId: e.fromNodeId,
      fromPort: e.fromPort,
      toNodeId: e.toNodeId,
      toPort: e.toPort
    }))
  }, [graph.edges])

  const entryNodeId = useMemo(
    () => graph.nodes.find((n) => mapNodeRegistry.get(n.kind)?.isEntry)?.id,
    [graph.nodes]
  )

  const handleMoveNodes = useCallback((positions: Record<string, { x: number; y: number }>) => {
    setGraph(
      (prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (positions[n.id] ? { ...n, x: positions[n.id].x, y: positions[n.id].y } : n))
      }),
      'Move nodes',
      `move:${Object.keys(positions).sort().join(',')}`
    )
  }, [setGraph])

  const handleConnect = useCallback((fromNodeId: string, fromPort: string, toNodeId: string, toPort?: string) => {
    if (fromNodeId === toNodeId) return
    setGraph((prev) => {
      const targetNode = prev.nodes.find((n) => n.id === toNodeId)
      const targetDef = targetNode ? mapNodeRegistry.get(targetNode.kind) : undefined
      const firstInput = targetDef && targetNode ? nodeInputs(targetDef, targetNode.params)[0]?.id : undefined
      const resolvedToPort = toPort ?? firstInput
      const exists = prev.edges.some(
        (e) =>
          e.fromNodeId === fromNodeId &&
          e.fromPort === fromPort &&
          e.toNodeId === toNodeId &&
          e.toPort === resolvedToPort
      )
      if (exists) return prev
      // Each named input channel takes one crisp incoming wire (replaces previous wire on that channel)
      const filtered = resolvedToPort
        ? prev.edges.filter((e) => !(e.toNodeId === toNodeId && (e.toPort ?? firstInput) === resolvedToPort))
        : prev.edges
      return {
        ...prev,
        edges: [
          ...filtered,
          { id: `e_${crypto.randomUUID().slice(0, 8)}`, fromNodeId, fromPort, toNodeId, toPort: resolvedToPort }
        ]
      }
    })
  }, [])

  const handleDisconnect = useCallback((edgeId: string) => {
    setGraph((prev) => ({ ...prev, edges: prev.edges.filter((e) => e.id !== edgeId) }))
  }, [])

  const handleAddNode = useCallback(
    (kind: string, at: { x: number; y: number }, autoConnectFrom?: { fromNodeId: string; fromPort: string }) => {
      const def = mapNodeRegistry.get(kind)
      const id = `n_${crypto.randomUUID().slice(0, 8)}`
      const saved = savedNodeDefaults[kind] ?? {}
      const nextNode: MapGraphNode = { id, kind, x: Math.round(at.x), y: Math.round(at.y), params: def ? nodeParams(def, saved) : { ...saved } }
      const firstInput = def ? nodeInputs(def, nextNode.params)[0] : undefined
      setGraph((prev) => ({
        ...prev,
        nodes: [...prev.nodes, nextNode],
        edges: autoConnectFrom && firstInput
          ? [
              ...prev.edges,
              {
                id: `e_${crypto.randomUUID().slice(0, 8)}`,
                fromNodeId: autoConnectFrom.fromNodeId,
                fromPort: autoConnectFrom.fromPort,
                toNodeId: id,
                toPort: firstInput.id
              }
            ]
          : prev.edges
      }))
      setSelectedNodeId(id)
      return id
    },
    [savedNodeDefaults]
  )

  const clipboard = useGraphClipboardProps({
    scope: 'mapgen',
    nodes: graph.nodes,
    edges: graph.edges,
    insert: ({ nodes, edges }) => {
      setGraph((prev) => ({ ...prev, nodes: [...prev.nodes, ...nodes], edges: [...prev.edges, ...edges] }), nodes.length === 1 ? 'Paste node' : `Paste ${nodes.length} nodes`)
      setSelectedNodeId(nodes[0]?.id ?? null)
      return nodes.map((n) => n.id)
    }
  })

  const handleDeleteNodes = useCallback((ids: readonly string[]) => {
    const idSet = new Set(ids)
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => !idSet.has(n.id)),
      edges: prev.edges.filter((e) => !idSet.has(e.fromNodeId) && !idSet.has(e.toNodeId))
    }))
    setSelectedNodeId((cur) => (cur && idSet.has(cur) ? null : cur))
  }, [])

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId]
  )
  const selectedDef = selectedNode ? mapNodeRegistry.get(selectedNode.kind) ?? null : null
  const SelectedInspector = selectedDef?.inspector ? mapGenInspectorRegistry.get(selectedDef.inspector)?.component : undefined

  /** The selected node's own settings (its inputs are edited in their port rows on the node). */
  const selectedFields = useMemo(
    () => (selectedNode && selectedDef ? nodeParamFields(selectedDef, selectedNode.params) : []),
    [selectedNode, selectedDef]
  )

  const patchSelectedNodeParams = (patch: Record<string, unknown>) => {
    if (!selectedNode) return
    patchNode(selectedNode.id, (n) => ({ ...n, params: { ...n.params, ...patch } }))
  }

  const resetSelectedNodeParams = () => {
    if (!selectedNode || !selectedDef) return
    const defaults = nodeParams(selectedDef, {})
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === selectedNode.id ? { ...n, params: defaults } : n))
    }))
  }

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

  // Apply final Map Output signal to MapScreen
  const handleApplyToMap = async () => {
    setBusy(true)
    try {
      const latest = await runGraph(graph, evalCacheRef.current)
      setEvalResult(latest)
      const out = mapGraphResult(graph, latest)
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
    } finally {
      setBusy(false)
    }
  }

  const recipeOptions = useMemo(
    () =>
      allRecipes.map((r) => ({
        value: r.id,
        label: r.name,
        group: r.category,
        note: r.description
      })),
    [allRecipes]
  )

  return (
    <MaterialTilesContext.Provider value={materialTiles}>
    <div ref={stageRef} className="relative h-full w-full overflow-hidden bg-bg select-none">
      <GraphSlateStackProvider>
        <NodeGraphEditor
          editorId="map-generator-graph"
          nodes={editorNodes}
          edges={editorEdges}
          entryNodeId={entryNodeId}
          templates={templates}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onMoveNodes={handleMoveNodes}
          onConnect={handleConnect}
          canConnect={canConnect}
          onDisconnect={handleDisconnect}
          onAddNode={handleAddNode}
          onDeleteNodes={handleDeleteNodes}
          extraNodeMenuItems={nodeMenuItems}
          onAddInput={handleAddInput}
          onToggleFold={handleToggleSettings}
          onSetCollapsed={handleSetCollapsed}
          onTogglePortExposed={handleTogglePortExposed}
          layoutKey={layoutKey}
          layoutFlow="data"
          onRemoveInput={handleRemoveInput}
          onTogglePortExpand={handleTogglePortExpand}
          history={graphHistory}
          clipboard={clipboard}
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
            <div className="flex flex-wrap items-center gap-1.5">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  title="Return to Map Editor"
                  className="inline-flex h-7 items-center gap-1 border border-line/55 tone-well-80 px-2 font-label text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Map</span>
                </button>
              )}

              <div className="w-[188px]">
                <BrowsePick
                  value={activeRecipeId}
                  onChange={(v) => {
                    if (v) loadRecipe(v)
                  }}
                  options={recipeOptions}
                  placeholder="Choose starter recipe…"
                  clearable={false}
                />
              </div>

              <div className="w-[152px]">
                <VectorField
                  value={[graph.width, graph.height]}
                  onChange={([w, h]) => syncRootDimensions(Math.round(w), Math.round(h))}
                  min={16}
                  max={512}
                  step={8}
                  labels={['W', 'H']}
                  unit="t"
                  proportional
                />
              </div>

              <div className="inline-flex h-7 items-center border border-line/55 tone-well-70">
                <button
                  type="button"
                  onClick={prevSeed}
                  disabled={!seedHistory.length}
                  title="Previous seed"
                  className="px-1.5 text-[10px] text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
                >
                  ←
                </button>
                <Input
                  value={graph.seed}
                  onChange={(e) => setGraph((prev) => ({ ...prev, seed: e.target.value }))}
                  className="h-6 w-[74px] border-0 bg-transparent px-1 font-mono text-[10.5px]"
                />
                <button
                  type="button"
                  onClick={rerollSeed}
                  title="Randomize seed"
                  className="px-1.5 text-dim hover:text-accent cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>

              <span className="h-4 w-px bg-line/40" />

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

              <Button variant="primary" size="sm" onClick={() => void handleApplyToMap()} disabled={busy}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>{busy ? 'Applying…' : 'Apply to Map'}</span>
              </Button>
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
                  {selectedNode && selectedDef ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-[10.5px] leading-snug text-dim">{selectedDef.description}</p>

                      <ExtensionSchemaInspector
                        fields={selectedFields}
                        values={nodeParams(selectedDef, selectedNode.params)}
                        onChange={patchSelectedNodeParams}
                        onReset={resetSelectedNodeParams}
                      />

                      {SelectedInspector && (
                        <div className="border-t border-line/40 pt-2">
                          <SelectedInspector params={selectedNode.params} onPatch={patchSelectedNodeParams} />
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

              {/* 3. Recipes & Vault Persistence Slate */}
              <GraphCanvasSlate
                open={isSlateOpen('recipes')}
                storageKey="mapGen.recipes.v2"
                title="Generator Recipes"
                tag={`${allRecipes.length}`}
                padded
                defaultCorner="top-left"
                defaultWidth={290}
                defaultHeight={460}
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

                    <div className="grid grid-cols-1 gap-1.5">
                      {allRecipes.map((rec) => {
                        const active = rec.id === activeRecipeId
                        return (
                          <div
                            key={rec.id}
                            className={cn(
                              'flex items-start justify-between gap-2 border p-2 transition-colors',
                              active
                                ? 'border-accent bg-accent/12'
                                : 'border-line/45 tone-well-60 hover:border-accent/60'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => loadRecipe(rec.id)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-ui text-[11px] font-semibold text-ink">
                                  {rec.name}
                                </span>
                                <span className="shrink-0 rounded-sm border border-line/50 px-1 py-0.2 font-mono text-[8.5px] uppercase text-dim">
                                  {rec.category}
                                </span>
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[10px] text-dim">{rec.description}</p>
                            </button>
                            {!rec.builtin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRecipe(rec.id)}
                                title="Delete saved recipe"
                                className="shrink-0 p-1 text-faint hover:text-alert cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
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
    </MaterialTilesContext.Provider>
  )
}
