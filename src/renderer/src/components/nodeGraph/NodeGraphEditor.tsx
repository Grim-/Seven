import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, ClipboardPaste, Copy, LayoutGrid, Play, Plus, Redo2, SlidersHorizontal, Trash2, Undo2, Unlink, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useStored } from '../../lib/stored'
import { openMenu, type MenuItem } from '../ui'
import { ANY_STATE, registerKeybinds, useKeyActions } from '../../store/keybinds'
import {
  CanvasEditorShell,
  CanvasStage2D,
  createCanvasStore,
  pickEntities2D,
  pickEntitiesInBox2D,
  useCanvasEditor,
  type Camera2D,
  type CanvasCommandDef,
  type CanvasEntity,
  type CanvasHistory,
  type CanvasPicker,
  type Point2D
} from '../canvasEditor'
import {
  addOutputPortPoint,
  autoLayoutGraph,
  bezierWireMidpoint,
  bezierWirePath,
  DEFAULT_NODE_WIDTH,
  FOLD_DROP_PORT,
  foldRowPoint,
  type GraphLayoutFlow,
  inputRows,
  graphContentBounds,
  inputPortPoint,
  measureBodyHeight,
  measureFooterHeight,
  measureNodeHeight,
  measureNodeWidth,
  NODE_HEADER_HEIGHT,
  NODE_PORT_ROW_HEIGHT,
  outputEdgePoint,
  outputPortPoint,
  portAndStepRows,
  wireDistance
} from './layout'
import { GraphPortLegend } from './GraphPortLegend'
import { NodeSpawnMenu, type QuickSpawnMenuState } from './NodeSpawnMenu'
import { arrangeOrderedPortTargets, nextOrderedStepSpawnPoint, reorderPortEdges } from './orderedPorts'
import { OrderedStepRow } from './OrderedStepRow'
import { formatPortTooltip, PortLabel } from './PortLabel'
import { PortSocket } from './PortSocket'
import type { GraphCanvasDrop, GraphEdgeItem, GraphNodeItem, GraphNodeTemplate, GraphPort, GraphPortTone, GraphWiring } from './types'
import { NodeSettingTabs } from './NodeSettingTabs'
import type { GraphClipboardProps } from './useGraphClipboardProps'

import type { GraphNodeSpec, GraphRunView } from '@shared/graphTypes'
import { GraphRunBadge, GraphRunWireText } from './run/GraphRunMarks'
import { TONE_BORDER, TONE_COLOR as TONE_STROKE } from './portTones'

/** How near a wire the middle of a dragged node must be to go on it. */
const WIRE_DROP_REACH = 40

/** The wire a dragged node would go in the middle of, and the ports it would use. */
interface WireDrop {
  edgeId: string
  nodeId: string
  inPort: string
  outPort: string
}

interface WireDraft {
  fromNodeId: string
  fromPort: string
  tone: GraphPortTone
  fromWorld: Point2D
  currentWorld: Point2D
}

export interface NodeGraphEditorProps<TData = unknown> {
  editorId: string
  nodes: readonly GraphNodeItem<TData>[]
  edges: readonly GraphEdgeItem[]
  entryNodeId?: string
  templates: readonly GraphNodeTemplate[]
  selectedNodeId: string | null
  onSelectNode: (id: string | null) => void
  /** Optional multi-selection listener receiving the full marquee / Shift-click node ID array. */
  onSelectNodes?: (ids: readonly string[]) => void
  onMoveNodes: (positions: Record<string, Point2D>) => void
  onConnect: (fromNodeId: string, fromPort: string, toNodeId: string, toPort?: string) => void
  /** When set, a dragged wire only targets inputs this accepts (others are skipped; folded ones are left out of the pick list). */
  canConnect?: (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) => boolean
  /** Optional plain-English conversion note shown while hovering a compatible target socket that converts types. */
  describeConnection?: (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) => string | null
  /**
   * Wiring by port type: the add-node list shows only nodes a wire fits, and a node dropped on a wire goes in the middle
   * of it. Without it every node is listed and dropping one on a wire only moves it.
   */
  wiring?: GraphWiring
  onDisconnect: (edgeId: string) => void
  /** Spawn a new node; optionally returns the newly created node ID so wire-drop spawning can auto-connect immediately! */
  onAddNode: (kind: string, at: Point2D, autoConnectFrom?: { fromNodeId: string; fromPort: string }, params?: Record<string, unknown>) => string | void
  /** Things dragged in from outside the canvas (a graph's property), each by its drag data type: dropped at a canvas point. */
  drops?: readonly GraphCanvasDrop[]
  /**
   * Called when the user clicks or drops a wire from a node's ghost `+` dynamic output socket.
   * When `spawnAndConnect` is supplied, atomically adds the new output port, creates that node, and connects them.
   */
  onAddDynamicOutput?: (nodeId: string, spawnAndConnect?: { kind: string; at: Point2D }) => string | void
  /** Called when the user drags from a node's ghost `+` output socket onto an existing target node. */
  onConnectNewDynamicOutput?: (fromNodeId: string, toNodeId: string) => void
  /** Called when the user clicks the remove button on a removable dynamic output port. */
  onRemoveDynamicOutput?: (nodeId: string, portId: string) => void
  /** Called when the user clicks a node's ghost `+` input row (`GraphNodeItem.addInputLabel`). */
  onAddInput?: (nodeId: string) => void
  /** Called when the user clicks a node's fold row (`GraphNodeItem.foldLabel`). */
  onToggleFold?: (nodeId: string) => void
  /** Called when the user picks one of a node's settings tabs (`GraphNodeItem.foldTabs`). */
  onPickFoldTab?: (nodeId: string, tab: string) => void
  /** Folds nodes to their headers or opens them (`GraphNodeItem.collapsed`): header chevron, node menu, Collapse All. */
  onSetCollapsed?: (nodeIds: readonly string[], collapsed: boolean) => void
  /** Each new value lays the graph out again (Auto Layout), e.g. when a preset is loaded. */
  layoutKey?: string | number
  /** How Auto Layout reads the graph (`GraphLayoutFlow`); `control` when not given. */
  layoutFlow?: GraphLayoutFlow
  /** Toggles whether a port (one with `GraphPort.exposed` set) is shown on Subgraph nodes running this graph. */
  onTogglePortExposed?: (nodeId: string, portId: string) => void
  /** Called when the user clicks the remove button on a removable input port. */
  onRemoveInput?: (nodeId: string, portId: string) => void
  /** Called when the user clicks the chevron of an expandable port. */
  onTogglePortExpand?: (nodeId: string, portId: string, side: 'in' | 'out') => void
  /** Called when the user drags steps in an `ordered` output port's vertical grid to change execution order. */
  onReorderPortEdges?: (
    fromNodeId: string,
    fromPort: string,
    orderedEdgeIds: readonly string[],
    arrangedPositions?: Record<string, Point2D>
  ) => void
  onDeleteNodes: (ids: readonly string[]) => void
  /** Initial saved camera viewport restored when opening this graph. */
  initialCamera?: Camera2D | null
  /** Fired (debounced) whenever the user pans or zooms the graph camera. */
  onCameraChange?: (camera: Camera2D) => void
  /** Copy / paste / duplicate of nodes and the wires between them (Ctrl+C / Ctrl+V / Ctrl+D, node menu): `useGraphClipboardProps`. */
  clipboard: GraphClipboardProps
  onNodeDoubleClick?: (node: GraphNodeItem<TData>) => void
  onEditNode?: (node: GraphNodeItem<TData>) => void
  extraNodeMenuItems?: (node: GraphNodeItem<TData>, selection: readonly string[]) => MenuItem[]
  /** Extra right-click menu items for a port row (e.g. Copy / Paste property value). */
  extraPortMenuItems?: (node: GraphNodeItem<TData>, port: GraphPort, side: 'in' | 'out', selection: readonly string[]) => MenuItem[]
  renderNodeHeaderExtra?: (node: GraphNodeItem<TData>, isSelected: boolean) => ReactNode
  renderNodeAttachedOverlay?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeBody?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeFooter?: (node: GraphNodeItem<TData>) => ReactNode
  leftTitle?: string
  leftPanel?: ReactNode
  leftHeaderExtra?: ReactNode
  rightTitle?: string
  rightPanel?: ReactNode
  rightHeaderExtra?: ReactNode
  /** Optional registered node definitions used to auto-generate the live socket shape & colour legend. */
  legendDefs?: readonly GraphNodeSpec[]
  toolbarExtra?: ReactNode
  canvasOverlayExtra?: ReactNode
  /** A run to show on the board (`graphRunView`): what it went through is lit, the rest dimmed, wires say what they carried. */
  run?: GraphRunView | null
  /** Brings a node into the middle of the view, each time a new object is given. */
  reveal?: { nodeId: string } | null
  /** Undo / redo (Ctrl+Z / Ctrl+Y, toolbar): every node editor has one (`useUndoableState` or `useCommandHistory`). */
  history: CanvasHistory
  className?: string
}

registerKeybinds([
  { id: 'graph.addNode', group: 'editors', label: 'Add a node at the cursor', hint: 'Opens the node list where the pointer is, in a node board.', defaultSpec: { code: 'Space', display: 'Space' } },
  { id: 'graph.copy', group: 'editors', label: 'Copy nodes', hint: 'Copies the picked nodes and groups of a node board.', defaultSpec: { code: 'KeyC', ctrl: true, display: 'Ctrl+C' } },
  { id: 'graph.paste', group: 'editors', label: 'Paste nodes', hint: 'Pastes copied nodes at the cursor in a node board.', defaultSpec: { code: 'KeyV', ctrl: true, display: 'Ctrl+V' } },
  { id: 'graph.duplicate', group: 'editors', label: 'Duplicate nodes', hint: 'Duplicates the picked nodes and groups of a node board.', defaultSpec: { code: 'KeyD', ctrl: true, display: 'Ctrl+D' } }
])

/**
 * Reusable 2D Visual Node Graph Editor built directly on Seven's `CanvasEditorShell`
 * and `CanvasStage2D`.
 * Features marquee & Shift-click multi-selection, dynamic `+` click-or-drag output sockets,
 * searchable cursor-anchored right-click & wire-drop node spawning, effortless wire disconnection,
 * and filled vs. hollow connection sockets.
 */
export function NodeGraphEditor<TData = unknown>(props: NodeGraphEditorProps<TData>) {
  const initialCamRef = useRef(props.initialCamera)
  initialCamRef.current = props.initialCamera
  const store = useMemo(
    () =>
      createCanvasStore({
        editorId: props.editorId,
        initialCamera: initialCamRef.current ?? undefined
      }),
    [props.editorId]
  )
  return <NodeGraphEditorInner {...props} store={store} />
}

function NodeGraphEditorInner<TData>({
  editorId,
  store,
  nodes,
  edges,
  entryNodeId,
  templates,
  selectedNodeId,
  onSelectNode,
  onSelectNodes,
  onMoveNodes,
  onConnect,
  canConnect,
  describeConnection,
  wiring,
  onDisconnect,
  onAddNode,
  drops,
  onAddDynamicOutput,
  onConnectNewDynamicOutput,
  onRemoveDynamicOutput,
  onAddInput,
  onToggleFold,
  onPickFoldTab,
  onSetCollapsed,
  layoutKey,
  layoutFlow,
  onTogglePortExposed,
  onRemoveInput,
  onTogglePortExpand,
  onReorderPortEdges,
  onDeleteNodes,
  initialCamera,
  onCameraChange,
  clipboard,
  onNodeDoubleClick,
  onEditNode,
  extraNodeMenuItems,
  extraPortMenuItems,
  renderNodeHeaderExtra,
  renderNodeAttachedOverlay,
  renderNodeBody,
  renderNodeFooter,
  leftTitle = 'Nodes',
  leftPanel,
  leftHeaderExtra,
  rightTitle = 'Inspector',
  rightPanel,
  rightHeaderExtra,
  legendDefs,
  toolbarExtra,
  canvasOverlayExtra,
  run,
  reveal,
  history,
  className
}: NodeGraphEditorProps<TData> & { store: ReturnType<typeof createCanvasStore> }) {
  const { onCopyNodes, onPasteNodes, onDuplicateNodes, canPaste } = clipboard
  const [dragDelta, setDragDelta] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null)
  const [wireDraft, setWireDraft] = useState<WireDraft | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [hoveredTarget, setHoveredTarget] = useState<{ nodeId: string; portId?: string } | null>(null)
  const [spawnMenu, setSpawnMenu] = useState<QuickSpawnMenuState | null>(null)
  const [showAllNodes, setShowAllNodes] = useStored(`seven.graph.${editorId}.showAllNodes`, false)
  const [wireDrop, setWireDrop] = useState<WireDrop | null>(null)
  /** Whether the dragged node can go on each wire it has come near, kept for the length of the drag. */
  const dropPorts = useRef(new Map<string, { inPort: string; outPort: string } | null>())
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const [selectionCount, setSelectionCount] = useState(0)
  const stageWrapRef = useRef<HTMLDivElement>(null)
  const lastEmittedPrimaryRef = useRef<string | null>(selectedNodeId)
  const onSelectNodeRef = useRef(onSelectNode)
  const onSelectNodesRef = useRef(onSelectNodes)
  const onCameraChangeRef = useRef(onCameraChange)
  const onCopyNodesRef = useRef(onCopyNodes)
  const onPasteNodesRef = useRef(onPasteNodes)
  const onDuplicateNodesRef = useRef(onDuplicateNodes)
  onSelectNodeRef.current = onSelectNode
  onSelectNodesRef.current = onSelectNodes
  onCameraChangeRef.current = onCameraChange
  onCopyNodesRef.current = onCopyNodes
  onPasteNodesRef.current = onPasteNodes
  onDuplicateNodesRef.current = onDuplicateNodes

  // Restore saved camera when switching boards if store wasn't recreated or initialCamera arrived async
  const appliedCameraForRef = useRef<string>('')
  useEffect(() => {
    if (!initialCamera) return
    const sig = `${editorId}`
    if (appliedCameraForRef.current === sig) return
    appliedCameraForRef.current = sig
    store.getState().setCamera(initialCamera)
  }, [editorId, initialCamera, store])

  // Debounced camera persistence callback
  useEffect(() => {
    let timer: number | null = null
    const unsub = store.subscribe((state, prev) => {
      if (state.camera === prev.camera) return
      if (timer !== null) window.clearTimeout(timer)
      const cam = state.camera
      timer = window.setTimeout(() => {
        timer = null
        onCameraChangeRef.current?.(cam)
      }, 320)
    })
    return () => {
      unsub()
      if (timer !== null) {
        window.clearTimeout(timer)
        onCameraChangeRef.current?.(store.getState().camera)
      }
    }
  }, [store])

  // Sync external selectedNodeId -> CanvasEditorStore ONLY when the parent genuinely changed it
  // (never clobber multi-node marquee or Shift+Click selections initiated on the canvas!).
  useEffect(() => {
    if (selectedNodeId === lastEmittedPrimaryRef.current) return
    lastEmittedPrimaryRef.current = selectedNodeId
    const st = store.getState()
    if (st.fsm.kind !== 'idle') return
    if (selectedNodeId) {
      if (!st.selection.includes(selectedNodeId)) {
        st.setSelection([selectedNodeId])
      }
    } else if (st.selection.length > 0) {
      st.setSelection([])
    }
  }, [selectedNodeId, store])

  useEffect(() => {
    return store.subscribe((state, prev) => {
      if (state.selection === prev.selection) return
      setSelectionCount(state.selection.length)
      const nextPrimary = state.selection[0] ?? null
      lastEmittedPrimaryRef.current = nextPrimary
      setSelectedEdgeId(null)
      onSelectNodesRef.current?.(state.selection)
      onSelectNodeRef.current(nextPrimary)
    })
  }, [store])

  const entities = useMemo<CanvasEntity[]>(
    () =>
      nodes.map((n, idx) => ({
        id: n.id,
        kind: 'graph_node',
        label: n.title,
        layerId: 'nodes',
        zBand: 'prop',
        zOrder: idx + (selectedNodeId === n.id ? 500 : 0),
        bounds: { x: n.x, y: n.y, w: measureNodeWidth(n), h: measureNodeHeight(n, edges) },
        selectable: true,
        draggable: true,
        resizable: false
      })),
    [nodes, edges, selectedNodeId]
  )

  const picker = useMemo<CanvasPicker>(
    () => ({
      pickAt: (_screenPt, worldPt, opts) => pickEntities2D(entities, worldPt, opts),
      pickInBox: (worldRect, opts) => pickEntitiesInBox2D(entities, worldRect, opts)
    }),
    [entities]
  )

  const contentBounds = useMemo(() => graphContentBounds(nodes, edges), [nodes, edges])
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])

  const findNodeRef = useRef((_id: string): GraphNodeItem<TData> | undefined => undefined)
  findNodeRef.current = (id) => nodeMap.get(id)
  useEffect(() => {
    const node = reveal && findNodeRef.current(reveal.nodeId)
    const stage = stageWrapRef.current
    if (!node || !stage) return
    const { zoom } = store.getState().camera
    store.getState().setCamera({
      x: stage.clientWidth / 2 - (node.x + measureNodeWidth(node) / 2) * zoom,
      y: stage.clientHeight / 2 - (node.y + measureNodeHeight(node, []) / 2) * zoom
    })
  }, [reveal, store])

  const offsetOf = (id: string): Point2D =>
    dragDelta && dragDelta.ids.has(id) ? { x: dragDelta.dx, y: dragDelta.dy } : { x: 0, y: 0 }

  /** Both ends of a drawn wire; null when one of its nodes is gone. */
  const wireEnds = (edge: GraphEdgeItem): [Point2D, Point2D] | null => {
    const fromNode = nodeMap.get(edge.fromNodeId)
    const toNode = nodeMap.get(edge.toNodeId)
    return fromNode && toNode ? [outputEdgePoint(fromNode, edge, edges), inputPortPoint(toNode, { x: 0, y: 0 }, edge.toPort, edges)] : null
  }

  /** The nearest wire a dragged node can go in the middle of: only for one node, with no wires of its own. */
  const wireDropAt = (ids: readonly string[], delta: Point2D): WireDrop | null => {
    const node = ids.length === 1 ? nodeMap.get(ids[0]) : undefined
    if (!wiring || !node || edges.some((e) => e.fromNodeId === node.id || e.toNodeId === node.id)) return null
    const middle = { x: node.x + delta.x + measureNodeWidth(node) / 2, y: node.y + delta.y + measureNodeHeight(node, edges) / 2 }
    const near = edges
      .flatMap((edge) => {
        const ends = wireEnds(edge)
        const distance = ends ? wireDistance(...ends, middle, WIRE_DROP_REACH) : Infinity
        return distance <= WIRE_DROP_REACH ? [{ edgeId: edge.id, distance }] : []
      })
      .sort((a, b) => a.distance - b.distance)
    for (const { edgeId } of near) {
      let ports = dropPorts.current.get(edgeId)
      if (ports === undefined) {
        ports = wiring.insertPorts(edgeId, node.id)
        dropPorts.current.set(edgeId, ports)
      }
      if (ports) return { edgeId, nodeId: node.id, ...ports }
    }
    return null
  }

  const endNodeDrag = () => {
    setDragDelta(null)
    setWireDrop(null)
    dropPorts.current.clear()
  }

  // Live wire dragging from output port socket to any node input socket (or empty canvas -> Searchable Spawn & Connect!)
  const startWireDrag = (
    e: React.PointerEvent,
    node: GraphNodeItem<TData>,
    portId: string,
    tone: GraphPortTone
  ) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()

    // Alt+Click output socket immediately severs its wire(s)!
    const portSpec = node.outputs.find((p) => p.id === portId)
    const isOrderedSource = Boolean(portSpec?.ordered)
    const portEdges = edges.filter((ed) => ed.fromNodeId === node.id && ed.fromPort === portId)
    const existingEdge = portEdges[0]
    if (e.altKey) {
      for (const ed of portEdges) onDisconnect(ed.id)
      return
    }

    setSpawnMenu(null)
    const fromWorld = outputPortPoint(node, portId, offsetOf(node.id), edges)
    const startClientX = e.clientX
    const startClientY = e.clientY

    const toWorld = (clientX: number, clientY: number): Point2D => {
      const rect = stageWrapRef.current?.getBoundingClientRect()
      const cam = store.getState().camera
      if (!rect) return fromWorld
      return {
        x: (clientX - rect.left - cam.x) / Math.max(0.05, cam.zoom),
        y: (clientY - rect.top - cam.y) / Math.max(0.05, cam.zoom)
      }
    }

    const viable = (candidate: GraphNodeItem<TData>, inPortId: string) => !canConnect || canConnect(node.id, portId, candidate.id, inPortId)
    const foldChoicesOf = (candidate: GraphNodeItem<TData>) => (candidate.foldedInputs ?? []).filter((p) => viable(candidate, p.id))

    const findTargetAt = (wPt: Point2D): { nodeId: string; portId?: string } | null => {
      for (const candidate of nodes) {
        if (candidate.id === node.id) continue
        const foldOffers = candidate.foldLabel ? foldChoicesOf(candidate).length > 0 : false
        const cw = measureNodeWidth(candidate)
        const overCard =
          wPt.x >= candidate.x - 10 && wPt.x <= candidate.x + cw && wPt.y >= candidate.y - 6 && wPt.y <= candidate.y + measureNodeHeight(candidate, edges)
        // 0. The fold row: pick one of the folded inputs this wire can feed
        if (foldOffers && overCard && Math.abs(wPt.y - foldRowPoint(candidate, { x: 0, y: 0 }, edges).y) <= NODE_PORT_ROW_HEIGHT / 2) {
          return { nodeId: candidate.id, portId: FOLD_DROP_PORT }
        }
        // Pure source nodes (`inputs: []` and no `headerInput`) accept no incoming wires
        if (candidate.inputs && candidate.inputs.length === 0 && !candidate.headerInput) {
          if (foldOffers && overCard) return { nodeId: candidate.id, portId: FOLD_DROP_PORT }
          continue
        }

        const wireableCandidateInputs = candidate.inputs?.filter((p) => p.wireable !== false)
        if (wireableCandidateInputs && wireableCandidateInputs.length > 0) {
          const viableInputs = wireableCandidateInputs.filter((p) => viable(candidate, p.id))
          if (!viableInputs.length) {
            if (foldOffers && overCard) return { nodeId: candidate.id, portId: FOLD_DROP_PORT }
            if (!candidate.headerInput) continue
          } else {
            // 1. Direct socket proximity match on any named input channel
            for (const inPort of viableInputs) {
              const inPt = inputPortPoint(candidate, { x: 0, y: 0 }, inPort.id, edges)
              if (Math.hypot(wPt.x - inPt.x, wPt.y - inPt.y) <= 24) {
                return { nodeId: candidate.id, portId: inPort.id }
              }
            }
            // 2. Card drop fallback: pick closest input channel vertically
            const w = measureNodeWidth(candidate)
            const h = measureNodeHeight(candidate, edges)
            const insideCard =
              wPt.x >= candidate.x - 10 && wPt.x <= candidate.x + w && wPt.y >= candidate.y - 6 && wPt.y <= candidate.y + h
            if (insideCard) {
              let bestPort = viableInputs[0].id
              let bestDy = Infinity
              for (const inPort of viableInputs) {
                const inPt = inputPortPoint(candidate, { x: 0, y: 0 }, inPort.id, edges)
                const dy = Math.abs(wPt.y - inPt.y)
                if (dy < bestDy) {
                  bestDy = dy
                  bestPort = inPort.id
                }
              }
              return { nodeId: candidate.id, portId: bestPort }
            }
            continue
          }
        } else if (candidate.inputs && !candidate.headerInput) {
          if (foldOffers && overCard) return { nodeId: candidate.id, portId: FOLD_DROP_PORT }
          continue
        }

        const w = measureNodeWidth(candidate)
        const h = measureNodeHeight(candidate, edges)
        const inPt = inputPortPoint(candidate, { x: 0, y: 0 }, undefined, edges)
        const nearSocket = Math.hypot(wPt.x - inPt.x, wPt.y - inPt.y) <= 28
        const insideCard =
          wPt.x >= candidate.x - 10 && wPt.x <= candidate.x + w && wPt.y >= candidate.y - 6 && wPt.y <= candidate.y + h
        if (nearSocket || insideCard) return { nodeId: candidate.id }
      }
      return null
    }

    setWireDraft({ fromNodeId: node.id, fromPort: portId, tone, fromWorld, currentWorld: fromWorld })

    const onMove = (ev: PointerEvent) => {
      const pt = toWorld(ev.clientX, ev.clientY)
      setWireDraft((prev) => (prev ? { ...prev, currentWorld: pt } : null))
      setHoveredTarget(findTargetAt(pt))
    }

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      const pt = toWorld(ev.clientX, ev.clientY)
      const target = findTargetAt(pt)
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY)
      setWireDraft(null)
      setHoveredTarget(null)

      if (target && target.nodeId !== node.id && target.portId === FOLD_DROP_PORT) {
        const candidate = nodes.find((n) => n.id === target.nodeId)
        const choices = candidate ? foldChoicesOf(candidate) : []
        if (choices.length === 1) {
          onConnect(node.id, portId, target.nodeId, choices[0].id)
          return
        }
        openMenu(
          ev,
          `Wire into ${candidate?.title ?? 'node'}`,
          choices.map((p) => ({ label: p.label, onSelect: () => onConnect(node.id, portId, target.nodeId, p.id) }))
        )
        return
      }
      if (target && target.nodeId !== node.id) {
        onConnect(node.id, portId, target.nodeId, target.portId)
        return
      }
      // Dropped on empty canvas after dragging -> open Searchable Spawn & Connect menu right at the drop point!
      if (dist >= 18) {
        const rect = stageWrapRef.current?.getBoundingClientRect()
        if (rect) {
          setSpawnMenu({
            screenX: ev.clientX - rect.left,
            screenY: ev.clientY - rect.top,
            worldPt: { x: Math.round(pt.x), y: Math.round(pt.y - 18) },
            connectFrom: { nodeId: node.id, portId, existingEdgeId: isOrderedSource ? undefined : existingEdge?.id }
          })
        }
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // Click OR drag directly from a node's ghost `+` dynamic output socket:
  // - Click -> opens searchable Node Picker right next to socket (picking spawns + adds pin + wires!)
  // - Drag onto existing node -> adds pin + connects directly to that node!
  // - Drag onto empty canvas -> opens searchable Node Picker at drop point (picking spawns + adds pin + wires!)
  const startAddOutputWire = (e: React.PointerEvent, node: GraphNodeItem<TData>) => {
    if (e.button !== 0 || !onAddDynamicOutput) return
    e.preventDefault()
    e.stopPropagation()

    setSpawnMenu(null)
    const fromWorld = addOutputPortPoint(node, offsetOf(node.id), edges)
    const startClientX = e.clientX
    const startClientY = e.clientY

    const toWorld = (clientX: number, clientY: number): Point2D => {
      const rect = stageWrapRef.current?.getBoundingClientRect()
      const cam = store.getState().camera
      if (!rect) return fromWorld
      return {
        x: (clientX - rect.left - cam.x) / Math.max(0.05, cam.zoom),
        y: (clientY - rect.top - cam.y) / Math.max(0.05, cam.zoom)
      }
    }

    const findTargetNodeAt = (wPt: Point2D): string | null => {
      for (const candidate of nodes) {
        if (candidate.id === node.id) continue
        const cw = measureNodeWidth(candidate)
        const ch = measureNodeHeight(candidate, edges)
        const inPt = inputPortPoint(candidate, { x: 0, y: 0 }, undefined, edges)
        const nearSocket = Math.hypot(wPt.x - inPt.x, wPt.y - inPt.y) <= 28
        const insideCard =
          wPt.x >= candidate.x - 10 && wPt.x <= candidate.x + cw && wPt.y >= candidate.y - 6 && wPt.y <= candidate.y + ch
        if (nearSocket || insideCard) return candidate.id
      }
      return null
    }

    let dragging = false
    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY)
      if (!dragging && dist < 8) return
      dragging = true
      const pt = toWorld(ev.clientX, ev.clientY)
      setWireDraft({ fromNodeId: node.id, fromPort: '__add__', tone: 'cyan', fromWorld, currentWorld: pt })
      const hitId = findTargetNodeAt(pt)
      setHoveredTarget(hitId ? { nodeId: hitId } : null)
    }

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setWireDraft(null)
      setHoveredTarget(null)

      const pt = toWorld(ev.clientX, ev.clientY)
      const rect = stageWrapRef.current?.getBoundingClientRect()
      if (dragging) {
        const targetId = findTargetNodeAt(pt)
        if (targetId && targetId !== node.id) {
          onConnectNewDynamicOutput?.(node.id, targetId)
          return
        }
        if (rect) {
          setSpawnMenu({
            screenX: ev.clientX - rect.left,
            screenY: ev.clientY - rect.top,
            worldPt: { x: Math.round(pt.x), y: Math.round(pt.y - 18) },
            addDynamicFrom: { nodeId: node.id }
          })
        }
        return
      }

      // Direct click on `+` output row/socket -> immediately add a new empty output pin. Zero extra menus!
      onAddDynamicOutput(node.id)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const commands = useMemo<CanvasCommandDef[]>(
    () => [
      {
        id: 'delete_selected',
        label: 'Delete selected',
        keybind: 'editor.delete',
        when: () => Boolean(selectedEdgeId || store.getState().selection.length),
        run: () => {
          if (selectedEdgeId) {
            onDisconnect(selectedEdgeId)
            setSelectedEdgeId(null)
            return
          }
          const sel = store.getState().selection
          if (sel.length) {
            onDeleteNodes(sel)
            store.getState().setSelection([])
          }
        }
      },
      {
        id: 'delete_selected_backspace',
        label: 'Delete selected',
        keybind: 'editor.deleteBack',
        when: () => Boolean(selectedEdgeId || store.getState().selection.length),
        run: () => {
          if (selectedEdgeId) {
            onDisconnect(selectedEdgeId)
            setSelectedEdgeId(null)
            return
          }
          const sel = store.getState().selection
          if (sel.length) {
            onDeleteNodes(sel)
            store.getState().setSelection([])
          }
        }
      }
    ],
    [selectedEdgeId, store, onDisconnect, onDeleteNodes]
  )

  const runAutoLayout = () => {
    const nextPositions = autoLayoutGraph(nodes, edges, entryNodeId, layoutFlow)
    if (Object.keys(nextPositions).length) onMoveNodes(nextPositions)
  }
  const laidOutKey = useRef<string | number | undefined>(0)
  useEffect(() => {
    if (layoutKey === undefined || layoutKey === 0 || layoutKey === laidOutKey.current || !nodes.length) return
    laidOutKey.current = layoutKey
    runAutoLayout()
  })
  const anyOpen = nodes.some((n) => !n.collapsed)

  const openCanvasMenu = (args: {
    screenPt: Point2D
    worldPt: Point2D
    hits: readonly { entityId: string }[]
    selection: readonly string[]
  }) => {
    const hitId = args.hits[0]?.entityId ?? null
    if (hitId) {
      setSpawnMenu(null)
      const node = nodeMap.get(hitId)
      const synthetic = {
        clientX: args.screenPt.x,
        clientY: args.screenPt.y,
        preventDefault: () => undefined,
        stopPropagation: () => undefined
      }
      const connectedEdges = edges.filter((ed) => ed.fromNodeId === hitId || ed.toNodeId === hitId)
      const activeSelection = args.selection.includes(hitId) ? args.selection : [hitId]
      const customItems = node && extraNodeMenuItems ? extraNodeMenuItems(node, activeSelection) : []
      const items: MenuItem[] = [
        ...(node && onEditNode
          ? [
              {
                label: 'Edit Properties',
                icon: <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />,
                onSelect: () => onEditNode(node)
              }
            ]
          : []),
        ...(node && onSetCollapsed
          ? [
              {
                label: node.collapsed ? 'Expand' : 'Collapse',
                icon: node.collapsed ? <ChevronDown className="h-3.5 w-3.5 text-accent" /> : <ChevronRight className="h-3.5 w-3.5 text-accent" />,
                onSelect: () => onSetCollapsed(activeSelection, !node.collapsed)
              }
            ]
          : []),
        ...(onCopyNodes
          ? [
              {
                label: activeSelection.length > 1 ? `Copy ${activeSelection.length} Nodes (Ctrl+C)` : 'Copy Node (Ctrl+C)',
                icon: <Copy className="h-3.5 w-3.5 text-accent" />,
                onSelect: () => onCopyNodes(activeSelection)
              }
            ]
          : []),
        ...(onDuplicateNodes
          ? [
              {
                label: activeSelection.length > 1 ? `Duplicate ${activeSelection.length} Nodes (Ctrl+D)` : 'Duplicate Node (Ctrl+D)',
                icon: <Copy className="h-3.5 w-3.5 text-dim" />,
                onSelect: () => {
                  const created = onDuplicateNodes(activeSelection)
                  if (created?.length) store.getState().setSelection([...created])
                }
              }
            ]
          : []),
        ...(canPaste && onPasteNodes
          ? [
              {
                label: 'Paste Here (Ctrl+V)',
                icon: <ClipboardPaste className="h-3.5 w-3.5 text-tint-cyan" />,
                onSelect: () => {
                  const created = onPasteNodes({ x: Math.round(args.worldPt.x + 32), y: Math.round(args.worldPt.y + 32) })
                  if (created?.length) store.getState().setSelection([...created])
                }
              }
            ]
          : []),
        ...customItems,
        ...(connectedEdges.length > 0
          ? [
              {
                label: `Disconnect all wires (${connectedEdges.length})`,
                icon: <Unlink className="h-3.5 w-3.5 text-accent" />,
                onSelect: () => {
                  for (const ed of connectedEdges) onDisconnect(ed.id)
                }
              }
            ]
          : []),
        {
          label: activeSelection.length > 1 ? `Delete ${activeSelection.length} nodes` : `Delete "${node?.title || hitId}"`,
          icon: <Trash2 className="h-3.5 w-3.5 text-alert" />,
          danger: true,
          onSelect: () => onDeleteNodes(activeSelection)
        }
      ]
      openMenu(synthetic, node?.title || 'Node', items)
      return
    }

    // Empty canvas right-click -> open searchable floating Node Picker right at cursor!
    const rect = stageWrapRef.current?.getBoundingClientRect()
    if (!rect) return
    setSpawnMenu({
      screenX: args.screenPt.x - rect.left,
      screenY: args.screenPt.y - rect.top,
      worldPt: { x: Math.round(args.worldPt.x), y: Math.round(args.worldPt.y) }
    })
  }

  // Space opens the node list at the cursor; Ctrl+C / Ctrl+V / Ctrl+D copy, paste and duplicate nodes and groups.
  /** The cursor on the stage (its centre when the cursor has not been over it, if `orCentre`), in screen and world. */
  const cursorOnStage = (orCentre = false): { rect: DOMRect; client: Point2D; world: Point2D } | null => {
    const rect = stageWrapRef.current?.getBoundingClientRect()
    if (!rect) return null
    const cursor = cursorRef.current ?? (orCentre ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null)
    if (!cursor || cursor.x < rect.left || cursor.x > rect.right || cursor.y < rect.top || cursor.y > rect.bottom) return null
    const cam = store.getState().camera
    const zoom = Math.max(0.05, cam.zoom)
    return { rect, client: cursor, world: { x: Math.round((cursor.x - rect.left - cam.x) / zoom), y: Math.round((cursor.y - rect.top - cam.y) / zoom) } }
  }
  const selected = () => store.getState().selection
  useKeyActions([
    { id: 'graph.copy', state: ANY_STATE, once: true, when: () => selected().length > 0, run: () => onCopyNodesRef.current(selected()) },
    {
      id: 'graph.paste',
      state: ANY_STATE,
      once: true,
      when: () => Boolean(onPasteNodesRef.current),
      run: () => {
        const created = onPasteNodesRef.current?.(cursorOnStage()?.world ?? null)
        if (created?.length) store.getState().setSelection([...created])
      }
    },
    {
      id: 'graph.duplicate',
      state: ANY_STATE,
      once: true,
      when: () => selected().length > 0,
      run: () => {
        const created = onDuplicateNodesRef.current(selected())
        if (created?.length) store.getState().setSelection([...created])
      }
    },
    {
      id: 'graph.addNode',
      state: ANY_STATE,
      once: true,
      when: () => Boolean(cursorOnStage(true)),
      run: () => {
        const at = cursorOnStage(true)
        if (at) setSpawnMenu({ screenX: at.client.x - at.rect.left, screenY: at.client.y - at.rect.top, worldPt: at.world })
      }
    }
  ])

  const openAddOrderedStepMenu = (e: React.PointerEvent, node: GraphNodeItem<TData>, portId: string) => {
    e.preventDefault()
    e.stopPropagation()
    const rect = stageWrapRef.current?.getBoundingClientRect()
    if (!rect) return
    const worldPt = nextOrderedStepSpawnPoint(nodes, edges, node.id, portId)
    setSpawnMenu({
      screenX: e.clientX - rect.left,
      screenY: e.clientY - rect.top,
      worldPt,
      connectFrom: { nodeId: node.id, portId }
    })
  }

  /** Lists the nodes that can go in the middle of a wire, at its middle. */
  const openInsertMenu = (edgeId: string) => {
    const edge = edges.find((e) => e.id === edgeId)
    const ends = edge && wireEnds(edge)
    if (!ends) return
    const { x, y, zoom } = store.getState().camera
    const middle = bezierWireMidpoint(...ends)
    setSpawnMenu({
      screenX: middle.x * zoom + x,
      screenY: middle.y * zoom + y,
      worldPt: { x: Math.round(middle.x - DEFAULT_NODE_WIDTH / 2), y: Math.round(middle.y - NODE_HEADER_HEIGHT) },
      betweenEdgeId: edgeId
    })
  }

  const spawnOffer = useMemo(() => {
    if (!spawnMenu || !wiring) return null
    if (spawnMenu.betweenEdgeId) return wiring.offerBetween(spawnMenu.betweenEdgeId)
    return spawnMenu.connectFrom ? wiring.offerFrom(spawnMenu.connectFrom.nodeId, spawnMenu.connectFrom.portId) : null
  }, [spawnMenu, wiring])

  const openAddMenuNearToolbar = () => {
    const cam = store.getState().camera
    const rect = stageWrapRef.current?.getBoundingClientRect()
    const zoom = Math.max(0.1, cam.zoom)
    const cx = rect ? (rect.width / 2 - cam.x) / zoom - 120 : 160 + nodes.length * 40
    const cy = rect ? (rect.height / 2 - cam.y) / zoom - 60 : 120 + (nodes.length % 4) * 30
    setSpawnMenu({
      screenX: 14,
      screenY: 48,
      worldPt: { x: Math.round(cx), y: Math.round(cy) }
    })
  }

  return (
    <CanvasEditorShell
      editorId={editorId}
      store={store}
      commands={commands}
      history={history}
      leftTitle={leftTitle}
      leftPanel={leftPanel}
      leftHeaderExtra={leftHeaderExtra}
      rightTitle={rightTitle}
      rightPanel={rightPanel}
      rightHeaderExtra={rightHeaderExtra}
      defaultLeftWidth={232}
      defaultRightWidth={340}
      className={className}
    >
      <div
        ref={stageWrapRef}
        className="relative h-full w-full"
        onPointerMove={(e) => {
          cursorRef.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerDown={() => {
          if (spawnMenu) setSpawnMenu(null)
        }}
        onDragOver={(e) => {
          if (!drops?.some((d) => e.dataTransfer.types.includes(d.type))) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }}
        onDrop={(e) => {
          const target = drops?.find((d) => e.dataTransfer.types.includes(d.type))
          const rect = stageWrapRef.current?.getBoundingClientRect()
          if (!target || !rect) return
          e.preventDefault()
          const cam = store.getState().camera
          const zoom = Math.max(0.05, cam.zoom)
          target.drop(e.dataTransfer.getData(target.type), { x: (e.clientX - rect.left - cam.x) / zoom, y: (e.clientY - rect.top - cam.y) / zoom })
        }}
      >
        <CanvasStage2D
          contentBounds={contentBounds}
          picker={picker}
          onDoubleClickHit={(hit) => {
            if (!onNodeDoubleClick) return
            const target = nodeMap.get(hit.entityId)
            if (target) onNodeDoubleClick(target)
          }}
          onOpenContextMenu={openCanvasMenu}
          onDragPreview={(ids, delta) => {
            if (spawnMenu) setSpawnMenu(null)
            setDragDelta({ ids: new Set(ids), dx: delta.x, dy: delta.y })
            setWireDrop(wireDropAt(ids, delta))
          }}
          onAbortDrag={endNodeDrag}
          onCommitDrag={(ids, delta) => {
            const drop = wireDropAt(ids, delta)
            endNodeDrag()
            if (Math.abs(delta.x) < 1 && Math.abs(delta.y) < 1) return
            const dropped = drop && nodeMap.get(drop.nodeId)
            if (wiring && dropped) {
              wiring.insertNode(drop.edgeId, dropped.id, { x: dropped.x + delta.x, y: dropped.y + delta.y })
              return
            }
            const next: Record<string, Point2D> = {}
            for (const id of ids) {
              const n = nodeMap.get(id)
              if (n) next[id] = { x: Math.round(n.x + delta.x), y: Math.round(n.y + delta.y) }
            }
            if (Object.keys(next).length) onMoveNodes(next)
          }}
          overlay={
            <>
              <div data-canvas-ui className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={openAddMenuNearToolbar}
                  title="Add a node (or right-click canvas / press Space)"
                  className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-accent px-2.5 font-ui text-[11.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-accent" />
                  Add Node
                </button>
                <button
                  type="button"
                  onClick={runAutoLayout}
                  title="Arrange nodes cleanly left-to-right"
                  className="shell-slate flex h-8 items-center gap-1.5 px-2.5 font-ui text-[11.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-accent" />
                  Auto Layout
                </button>
                {onSetCollapsed && nodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSetCollapsed(nodes.map((n) => n.id), anyOpen)}
                    title={anyOpen ? 'Fold every node to its header' : 'Open every node'}
                    className="shell-slate flex h-8 items-center gap-1.5 px-2.5 font-ui text-[11.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                  >
                    {anyOpen ? <ChevronRight className="h-3.5 w-3.5 text-accent" /> : <ChevronDown className="h-3.5 w-3.5 text-accent" />}
                    {anyOpen ? 'Collapse All' : 'Expand All'}
                  </button>
                )}
                {history && (
                  <div className="shell-slate flex h-8 items-center divide-x divide-line/40">
                    <button
                      type="button"
                      disabled={!history.canUndo}
                      onClick={() => history.undo()}
                      title={history.undoLabel ? `Undo: ${history.undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
                      className="flex h-8 w-8 items-center justify-center text-ink hover:text-accent disabled:opacity-35 disabled:cursor-default cursor-pointer"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!history.canRedo}
                      onClick={() => history.redo()}
                      title={history.redoLabel ? `Redo: ${history.redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'}
                      className="flex h-8 w-8 items-center justify-center text-ink hover:text-accent disabled:opacity-35 disabled:cursor-default cursor-pointer"
                    >
                      <Redo2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {selectionCount > 1 && (
                  <span className="shell-slate flex h-8 items-center border-l-2 border-l-accent px-2.5 font-data text-[11px] font-semibold text-accent">
                    {selectionCount} selected
                  </span>
                )}
                {selectedEdgeId && wiring && (
                  <button
                    type="button"
                    onClick={() => openInsertMenu(selectedEdgeId)}
                    title="Add a node in the middle of this wire (or drag a loose node onto it)"
                    className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-accent px-2.5 font-ui text-[11.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-accent" />
                    Insert Node
                  </button>
                )}
                {selectedEdgeId && (
                  <button
                    type="button"
                    onClick={() => {
                      onDisconnect(selectedEdgeId)
                      setSelectedEdgeId(null)
                    }}
                    className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-alert px-2.5 font-ui text-[11.5px] font-semibold text-alert hover:brightness-110 cursor-pointer"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    Disconnect Wire
                  </button>
                )}
                {toolbarExtra}
              </div>
              <div data-canvas-ui className="pointer-events-auto absolute bottom-3 left-3 z-10 flex phone:hidden">
                <GraphPortLegend defs={legendDefs} nodes={nodes} className="shell-slate px-2.5 py-1 shadow-md" />
              </div>
              {canvasOverlayExtra}
            </>
          }
        >
          <NodeGraphCanvasLayers
            nodes={nodes}
            edges={edges}
            entryNodeId={entryNodeId}
            nodeMap={nodeMap}
            run={run ?? null}
            offsetOf={offsetOf}
            selectedEdgeId={selectedEdgeId}
            hoveredEdgeId={hoveredEdgeId}
            onHoverEdge={setHoveredEdgeId}
            onSelectEdge={(edgeId) => {
              setSelectedEdgeId(edgeId)
              if (edgeId) store.getState().setSelection([])
            }}
            onDisconnectEdge={(edgeId) => {
              onDisconnect(edgeId)
              if (selectedEdgeId === edgeId) setSelectedEdgeId(null)
              if (hoveredEdgeId === edgeId) setHoveredEdgeId(null)
            }}
            hoveredTarget={hoveredTarget}
            wireDraft={wireDraft}
            wireDrop={wireDrop}
            canConnect={canConnect}
            describeConnection={describeConnection}
            onStartWire={startWireDrag}
            onStartAddOutput={onAddDynamicOutput ? startAddOutputWire : undefined}
            onRemoveDynamicOutput={onRemoveDynamicOutput}
            onAddInput={onAddInput}
            onToggleFold={onToggleFold}
            onPickFoldTab={onPickFoldTab}
            onSetCollapsed={onSetCollapsed}
            onTogglePortExposed={onTogglePortExposed}
            onRemoveInput={onRemoveInput}
            onTogglePortExpand={onTogglePortExpand}
            onReorderPortEdges={onReorderPortEdges}
            onAddOrderedStep={openAddOrderedStepMenu}
            onSelectTargetNode={(targetId) => store.getState().setSelection([targetId])}
            getCameraZoom={() => Math.max(0.1, store.getState().camera.zoom)}
            onNodeDoubleClick={onNodeDoubleClick}
            onEditNode={onEditNode}
            extraPortMenuItems={extraPortMenuItems}
            renderNodeHeaderExtra={renderNodeHeaderExtra}
            renderNodeAttachedOverlay={renderNodeAttachedOverlay}
            renderNodeBody={renderNodeBody}
            renderNodeFooter={renderNodeFooter}
          />
        </CanvasStage2D>

        {/* Cursor-Anchored Hierarchical Auto-Focused Node Menu (Right-click, Space, wire-drop, or Add Node button) */}
        {spawnMenu && (
          <NodeSpawnMenu
            state={spawnMenu}
            stageRef={stageWrapRef}
            templates={templates}
            offer={spawnOffer}
            showAll={showAllNodes}
            onShowAll={spawnOffer && !spawnMenu.betweenEdgeId ? setShowAllNodes : undefined}
            onDisconnectExisting={
              spawnMenu.connectFrom?.existingEdgeId
                ? () => {
                    onDisconnect(spawnMenu.connectFrom!.existingEdgeId!)
                    setSpawnMenu(null)
                  }
                : undefined
            }
            onAddEmptyPin={
              spawnMenu.addDynamicFrom && onAddDynamicOutput
                ? () => {
                    onAddDynamicOutput(spawnMenu.addDynamicFrom!.nodeId)
                    setSpawnMenu(null)
                  }
                : undefined
            }
            onPick={(template) => {
              const { kind, params } = template
              if (spawnMenu.betweenEdgeId) {
                wiring?.addBetween(spawnMenu.betweenEdgeId, template, spawnMenu.worldPt)
                setSpawnMenu(null)
                return
              }
              if (spawnMenu.addDynamicFrom && onAddDynamicOutput) {
                onAddDynamicOutput(spawnMenu.addDynamicFrom.nodeId, { kind, at: spawnMenu.worldPt })
                setSpawnMenu(null)
                return
              }
              const autoFrom = spawnMenu.connectFrom
                ? { fromNodeId: spawnMenu.connectFrom.nodeId, fromPort: spawnMenu.connectFrom.portId }
                : undefined
              onAddNode(kind, spawnMenu.worldPt, autoFrom, params)
              setSpawnMenu(null)
            }}
            onClose={() => setSpawnMenu(null)}
          />
        )}
      </div>
    </CanvasEditorShell>
  )
}

function NodeGraphCanvasLayers<TData>({
  nodes,
  edges,
  entryNodeId,
  nodeMap,
  run,
  offsetOf,
  selectedEdgeId,
  hoveredEdgeId,
  onHoverEdge,
  onSelectEdge,
  onDisconnectEdge,
  hoveredTarget,
  wireDraft,
  wireDrop,
  canConnect,
  describeConnection,
  onStartWire,
  onStartAddOutput,
  onRemoveDynamicOutput,
  onAddInput,
  onToggleFold,
  onPickFoldTab,
  onSetCollapsed,
  onTogglePortExposed,
  onRemoveInput,
  onTogglePortExpand,
  onReorderPortEdges,
  onAddOrderedStep,
  onSelectTargetNode,
  getCameraZoom,
  onNodeDoubleClick,
  onEditNode,
  extraPortMenuItems,
  renderNodeHeaderExtra,
  renderNodeAttachedOverlay,
  renderNodeBody,
  renderNodeFooter
}: {
  nodes: readonly GraphNodeItem<TData>[]
  edges: readonly GraphEdgeItem[]
  entryNodeId?: string
  nodeMap: Map<string, GraphNodeItem<TData>>
  run: GraphRunView | null
  offsetOf: (id: string) => Point2D
  selectedEdgeId: string | null
  hoveredEdgeId: string | null
  onHoverEdge: (id: string | null) => void
  onSelectEdge: (id: string | null) => void
  onDisconnectEdge: (id: string) => void
  hoveredTarget: { nodeId: string; portId?: string } | null
  wireDraft: WireDraft | null
  wireDrop: WireDrop | null
  canConnect?: (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) => boolean
  describeConnection?: (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) => string | null
  onStartWire: (e: React.PointerEvent, node: GraphNodeItem<TData>, portId: string, tone: GraphPortTone) => void
  onStartAddOutput?: (e: React.PointerEvent, node: GraphNodeItem<TData>) => void
  onRemoveDynamicOutput?: (nodeId: string, portId: string) => void
  onAddInput?: (nodeId: string) => void
  /** Called when the user clicks a node's fold row (`GraphNodeItem.foldLabel`). */
  onToggleFold?: (nodeId: string) => void
  /** Called when the user picks one of a node's settings tabs (`GraphNodeItem.foldTabs`). */
  onPickFoldTab?: (nodeId: string, tab: string) => void
  onSetCollapsed?: (nodeIds: readonly string[], collapsed: boolean) => void
  onTogglePortExposed?: (nodeId: string, portId: string) => void
  onRemoveInput?: (nodeId: string, portId: string) => void
  onTogglePortExpand?: (nodeId: string, portId: string, side: 'in' | 'out') => void
  onReorderPortEdges?: (
    fromNodeId: string,
    fromPort: string,
    orderedEdgeIds: readonly string[],
    arrangedPositions?: Record<string, Point2D>
  ) => void
  onAddOrderedStep?: (e: React.PointerEvent, node: GraphNodeItem<TData>, portId: string) => void
  onSelectTargetNode: (nodeId: string) => void
  getCameraZoom: () => number
  onNodeDoubleClick?: (node: GraphNodeItem<TData>) => void
  onEditNode?: (node: GraphNodeItem<TData>) => void
  extraPortMenuItems?: (node: GraphNodeItem<TData>, port: GraphPort, side: 'in' | 'out', selection: readonly string[]) => MenuItem[]
  renderNodeHeaderExtra?: (node: GraphNodeItem<TData>, isSelected: boolean) => ReactNode
  renderNodeAttachedOverlay?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeBody?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeFooter?: (node: GraphNodeItem<TData>) => ReactNode
}) {
  const selection = useCanvasEditor((s) => s.selection)
  const selectedSet = useMemo(() => new Set(selection), [selection])
  const [stepDrag, setStepDrag] = useState<{
    nodeId: string
    portId: string
    edgeId: string
    fromIdx: number
    overIdx: number
  } | null>(null)

  const commitPortReorder = (fromNodeId: string, fromPort: string, nextEdgeIds: readonly string[]) => {
    if (!onReorderPortEdges) return
    const reordered = reorderPortEdges(edges, fromNodeId, fromPort, nextEdgeIds)
    const arranged = arrangeOrderedPortTargets(nodes, reordered, fromNodeId, fromPort)
    onReorderPortEdges(fromNodeId, fromPort, nextEdgeIds, Object.keys(arranged).length ? arranged : undefined)
  }

  const startStepReorderDrag = (
    e: React.PointerEvent,
    fromNodeId: string,
    fromPort: string,
    edgeId: string,
    fromIdx: number,
    portSteps: readonly GraphEdgeItem[],
    targetNodeId: string
  ) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()

    const startX = e.clientX
    const startY = e.clientY
    let moved = false
    let latestOverIdx = fromIdx

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY)
      if (!moved && dist < 4) return
      moved = true
      const zoom = getCameraZoom()
      const deltaRows = (ev.clientY - startY) / (NODE_PORT_ROW_HEIGHT * zoom)
      latestOverIdx = Math.max(0, Math.min(portSteps.length - 1, Math.round(fromIdx + deltaRows)))
      setStepDrag({ nodeId: fromNodeId, portId: fromPort, edgeId, fromIdx, overIdx: latestOverIdx })
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setStepDrag(null)

      if (!moved) {
        onSelectTargetNode(targetNodeId)
        return
      }
      if (latestOverIdx !== fromIdx && portSteps.length > 1) {
        const nextIds = portSteps.map((s) => s.id)
        const [picked] = nextIds.splice(fromIdx, 1)
        nextIds.splice(latestOverIdx, 0, picked)
        commitPortReorder(fromNodeId, fromPort, nextIds)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // Pre-index outgoing edges as arrays per `nodeId::portId` so multi-wire & ordered ports preserve every edge in order
  const outgoingEdgesByPort = useMemo(() => {
    const map = new Map<string, GraphEdgeItem[]>()
    for (const ed of edges) {
      const key = `${ed.fromNodeId}::${ed.fromPort}`
      const list = map.get(key)
      if (list) list.push(ed)
      else map.set(key, [ed])
    }
    return map
  }, [edges])

  const incomingEdgesMap = useMemo(() => {
    const map = new Map<string, GraphEdgeItem[]>()
    for (const ed of edges) {
      const list = map.get(ed.toNodeId) ?? []
      list.push(ed)
      map.set(ed.toNodeId, list)
    }
    return map
  }, [edges])

  return (
    <>
      {/* Subtle architectural dot grid spanning the graph workspace */}
      <div
        className="pointer-events-none absolute -left-[4000px] -top-[4000px] h-[12000px] w-[12000px] opacity-30"
        style={{
          backgroundImage: 'radial-gradient(circle, var(--color-line) 1.25px, transparent 1.25px)',
          backgroundSize: '28px 28px'
        }}
      />

      {/* SVG Bézier Edge Wires Layer */}
      <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
        {edges.map((edge) => {
          const fromNode = nodeMap.get(edge.fromNodeId)
          const toNode = nodeMap.get(edge.toNodeId)
          if (!fromNode || !toNode) return null
          const portSpec = fromNode.outputs.find((p) => p.id === edge.fromPort)
          const fromPt = outputEdgePoint(fromNode, edge, edges, offsetOf(fromNode.id))
          const toPt = inputPortPoint(toNode, offsetOf(toNode.id), edge.toPort, edges)
          const d = bezierWirePath(fromPt, toPt)
          const mid = bezierWireMidpoint(fromPt, toPt)
          const isSelected = selectedEdgeId === edge.id
          const isHovered = hoveredEdgeId === edge.id
          const takesNode = wireDrop?.edgeId === edge.id
          const stroke = takesNode
            ? 'var(--color-ok)'
            : isSelected
              ? 'var(--color-accent)'
              : isHovered
                ? 'var(--color-alert)'
                : TONE_STROKE[portSpec?.tone ?? 'default']
          const ran = run?.wires.has(edge.id) ?? false
          return (
            <g
              key={edge.id}
              onPointerEnter={() => onHoverEdge(edge.id)}
              onPointerLeave={() => {
                if (hoveredEdgeId === edge.id) onHoverEdge(null)
              }}
            >
              {/* Wide invisible hit stroke for effortless hovering, clicking, double-click cutting & right-clicking */}
              <path
                data-canvas-ui
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={18}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  if (e.altKey) {
                    onDisconnectEdge(edge.id)
                    return
                  }
                  onSelectEdge(isSelected ? null : edge.id)
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  onDisconnectEdge(edge.id)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onDisconnectEdge(edge.id)
                }}
              />
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={takesNode ? 5 : isSelected || isHovered ? 3.2 : 2.2}
                strokeLinecap="round"
                opacity={takesNode || isSelected || isHovered || ran ? 1 : run ? 0.18 : 0.85}
              />
              {ran && <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth={4} strokeLinecap="round" className="graph-run-flow" />}
              <circle cx={toPt.x} cy={toPt.y} r={3.5} fill={stroke} opacity={run && !ran ? 0.18 : 1} />

              {/* Midpoint quick-cut × badge shown on wire hover or selection */}
              {(isHovered || isSelected) && (
                <g
                  data-canvas-ui
                  transform={`translate(${mid.x}, ${mid.y})`}
                  className="pointer-events-auto cursor-pointer"
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    onDisconnectEdge(edge.id)
                  }}
                >
                  <circle r={10} fill="var(--color-bg)" stroke="var(--color-alert)" strokeWidth={1.75} />
                  <path d="M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5" stroke="var(--color-alert)" strokeWidth={1.75} strokeLinecap="round" />
                </g>
              )}
            </g>
          )
        })}

        {/* Active Wire-Creation Preview */}
        {wireDraft && (
          <path
            d={bezierWirePath(wireDraft.fromWorld, wireDraft.currentWorld)}
            fill="none"
            stroke={TONE_STROKE[wireDraft.tone]}
            strokeWidth={2.5}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* What each wire carried in the run being shown */}
      {run &&
        edges.map((edge) => {
          const went = run.wires.get(edge.id)
          const fromNode = nodeMap.get(edge.fromNodeId)
          const toNode = nodeMap.get(edge.toNodeId)
          if (!went || !fromNode || !toNode) return null
          const at = bezierWireMidpoint(outputEdgePoint(fromNode, edge, edges, offsetOf(fromNode.id)), inputPortPoint(toNode, offsetOf(toNode.id), edge.toPort, edges))
          return <GraphRunWireText key={edge.id} went={went} at={at} full={hoveredEdgeId === edge.id || selectedEdgeId === edge.id} />
        })}

      {/* Live Wire-Conversion Note Pill */}
      {wireDraft &&
        hoveredTarget &&
        hoveredTarget.portId &&
        hoveredTarget.portId !== FOLD_DROP_PORT &&
        describeConnection &&
        (() => {
          const note = describeConnection(wireDraft.fromNodeId, wireDraft.fromPort, hoveredTarget.nodeId, hoveredTarget.portId)
          if (!note) return null
          return (
            <div
              style={{ left: wireDraft.currentWorld.x + 14, top: wireDraft.currentWorld.y - 26 }}
              className="shell-slate pointer-events-none absolute z-50 border-l-2 border-l-ok px-2 py-0.5 font-ui text-[10px] font-semibold text-ink shadow-lg whitespace-nowrap"
            >
              Converts: {note}
            </div>
          )
        })()}

      {/* Visual Node Cards Layer */}
      {nodes.map((node) => {
        const off = offsetOf(node.id)
        const w = measureNodeWidth(node)
        const bodyH = measureBodyHeight(node)
        const footerH = measureFooterHeight(node)
        const h = measureNodeHeight(node, edges)
        const isSelected = selectedSet.has(node.id)
        const isDropTarget = hoveredTarget?.nodeId === node.id
        const isEntry = node.isEntry || node.id === entryNodeId
        const went = run?.nodes.get(node.id)
        const incoming = incomingEdgesMap.get(node.id) ?? []
        const namedInputs = node.inputs
        const wireableInputs = namedInputs?.filter((p) => p.wireable !== false) ?? []
        const hasNamedInputs = wireableInputs.length > 0
        const hasHeaderInput = namedInputs === undefined || Boolean(node.headerInput)
        const leftRows = inputRows(node, edges)
        const rightRows = portAndStepRows(node, edges)
        const portRow = new Map(leftRows.flatMap((r, i) => (r.kind === 'port' ? [[r.port.id, i] as const] : [])))
        const outPortRow = new Map(rightRows.flatMap((r, i) => (r.kind === 'port' ? [[r.port.id, i] as const] : [])))
        const rowCount = node.collapsed ? 0 : Math.max(leftRows.length, rightRows.length)
        const FoldChevron = node.foldOpen ? ChevronDown : ChevronRight

        return (
          <div
            key={node.id}
            style={{
              left: node.x + off.x,
              top: node.y + off.y,
              width: w,
              minHeight: h
            }}
            onDoubleClick={(e) => {
              if (!onNodeDoubleClick) return
              e.stopPropagation()
              onNodeDoubleClick(node)
            }}
            className="group/node absolute overflow-visible select-none"
          >
            {/* Inner visual card */}
            <div
              className={cn(
                'shell-slate flex h-full w-full flex-col border-l-[3px] shadow-xl transition-shadow',
                TONE_BORDER[node.accentTone ?? 'default'],
                run && !went && !isSelected && 'opacity-35',
                went && (went.status === 'fail' ? 'ring-1 ring-alert' : 'ring-1 ring-ok/60'),
                isSelected && 'ring-2 ring-accent shadow-2xl',
                isDropTarget && 'ring-2 ring-ok'
              )}
            >
              {/* Header */}
              <div
                style={{ height: NODE_HEADER_HEIGHT }}
                className="flex shrink-0 items-center justify-between gap-1.5 border-b border-line/35 px-3"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  {onSetCollapsed && (
                    <button
                      type="button"
                      data-canvas-ui
                      title={node.collapsed ? 'Expand' : 'Collapse'}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSetCollapsed([node.id], !node.collapsed)
                      }}
                      className="-ml-1.5 flex h-5 w-5 shrink-0 items-center justify-center text-dim hover:text-accent cursor-pointer"
                    >
                      {node.collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  {isEntry && (
                    <span title="Entry Node" className="inline-flex h-4 w-4 shrink-0 items-center justify-center bg-ok/20 text-ok">
                      <Play className="h-2.5 w-2.5 fill-current" />
                    </span>
                  )}
                  <span className="truncate font-display text-[12.5px] font-bold text-ink">{node.title}</span>
                </div>
                <div className="pointer-events-auto flex shrink-0 items-center gap-1">
                  {went && <GraphRunBadge went={went} />}
                  {node.badge && (
                    <span className="font-data text-[9.5px] font-bold text-dim">{node.badge}</span>
                  )}
                  {renderNodeHeaderExtra?.(node, isSelected)}
                  {onEditNode && (
                    <button
                      type="button"
                      data-canvas-ui
                      title="Edit node properties"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditNode(node)
                      }}
                      className={cn(
                        'flex h-5 w-5 items-center justify-center text-dim transition-opacity hover:text-accent cursor-pointer',
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover/node:opacity-100'
                      )}
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Domain Body Preview (hidden cleanly when bodyHeight === 0; edge-to-edge when bodyFlush is true!) */}
              {bodyH > 0 && !node.collapsed && (
                <div
                  style={{ height: bodyH }}
                  className={cn(
                    'shrink-0 overflow-hidden text-[11px] leading-snug text-dim',
                    !node.bodyFlush && 'px-3 py-1.5'
                  )}
                >
                  {renderNodeBody ? renderNodeBody(node) : (node.subtitle || 'Configure in Inspector')}
                </div>
              )}

              {/* Typed Input & Output Channel Rows (symmetric left inputs / right outputs + ghost `+` output row!) */}
              <div className={cn('pointer-events-auto flex flex-col py-1', bodyH > 0 && 'border-t border-line/25', node.collapsed && 'hidden')}>
                {Array.from({ length: rowCount }, (_, rowIdx) => {
                  const left = leftRows[rowIdx]
                  const right = rightRows[rowIdx]
                  const inPort = left?.kind === 'port' ? left.port : undefined
                  const outPort = right?.kind === 'port' ? right.port : undefined
                  const stepRow = right?.kind === 'step' ? right : undefined
                  const inEdges = inPort
                    ? incoming.filter((ed) => (ed.toPort ? ed.toPort === inPort.id : rowIdx === 0))
                    : []
                  const inViable = Boolean(
                    wireDraft &&
                      inPort &&
                      inPort.wireable !== false &&
                      wireDraft.fromNodeId !== node.id &&
                      (!canConnect || canConnect(wireDraft.fromNodeId, wireDraft.fromPort, node.id, inPort.id))
                  )
                  const inDimmed = Boolean(wireDraft && inPort && (inPort.wireable === false || wireDraft.fromNodeId === node.id || !inViable))
                  return (
                    <div
                      key={`${inPort?.id ?? 'ni'}_${outPort?.id ?? stepRow?.edge.id ?? 'no'}_${rowIdx}`}
                      style={{ height: NODE_PORT_ROW_HEIGHT }}
                      className="group/port flex items-center justify-between gap-2 pl-3.5 pr-4"
                    >
                      {/* Left channel: Named Input label, section header, add-input button, or fold/tab row */}
                      {inPort ? (
                        <div
                          className={cn('flex min-w-0 items-center gap-1 transition-opacity', inDimmed && 'opacity-30')}
                          onContextMenu={(e) => {
                            const activeSelection = selectedSet.has(node.id) ? [...selectedSet] : [node.id]
                            const portItems = extraPortMenuItems ? extraPortMenuItems(node, inPort, 'in', activeSelection) : []
                            const disconnectItems: MenuItem[] = inEdges.map((ed) => {
                              const src = nodeMap.get(ed.fromNodeId)
                              return {
                                label: `Disconnect from "${src?.title || ed.fromNodeId}"`,
                                icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                                danger: true,
                                onSelect: () => onDisconnectEdge(ed.id)
                              }
                            })
                            const items: MenuItem[] = [
                              ...portItems,
                              ...(portItems.length && disconnectItems.length ? [{ label: '', separator: true }] : []),
                              ...disconnectItems
                            ]
                            if (!items.length) return
                            e.preventDefault()
                            e.stopPropagation()
                            openMenu(e, inPort.label, items)
                          }}
                        >
                          <PortLabel
                            port={inPort}
                            side="in"
                            faded={inPort.preset && inEdges.length === 0}
                            onToggle={onTogglePortExpand ? () => onTogglePortExpand(node.id, inPort.id, 'in') : undefined}
                            onRemove={onRemoveInput ? () => onRemoveInput(node.id, inPort.id) : undefined}
                            onExpose={onTogglePortExposed && inPort.exposed !== undefined ? () => onTogglePortExposed(node.id, inPort.id) : undefined}
                          />
                          {inPort.editor && inEdges.length === 0 && (
                            <div
                              data-canvas-ui
                              onPointerDown={(e) => e.stopPropagation()}
                              onWheel={(e) => e.stopPropagation()}
                              className="ml-1 flex min-w-0 shrink-0 items-center"
                            >
                              {inPort.editor}
                            </div>
                          )}
                          {inEdges.length > 0 && (
                            <button
                              type="button"
                              data-canvas-ui
                              title={`Disconnect "${inPort.label}"`}
                              onPointerDown={(e) => {
                                e.stopPropagation()
                                for (const ed of inEdges) onDisconnectEdge(ed.id)
                              }}
                              className="flex h-4 w-4 shrink-0 items-center justify-center text-faint opacity-0 transition-opacity group-hover/port:opacity-100 hover:text-alert cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ) : left?.kind === 'section' ? (
                        <span className="truncate pt-1.5 font-ui text-[9px] font-bold uppercase tracking-wider text-faint">{left.label}</span>
                      ) : left?.kind === 'add' && onAddInput ? (
                        <button
                          type="button"
                          data-canvas-ui
                          title={`Add "${node.addInputLabel}"`}
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            onAddInput(node.id)
                          }}
                          className="flex min-w-0 items-center gap-1 text-tint-cyan/75 transition-colors hover:text-tint-cyan cursor-pointer"
                        >
                          <Plus className="h-3 w-3 shrink-0" />
                          <span className="truncate font-ui text-[10px] font-semibold">{node.addInputLabel}</span>
                        </button>
                      ) : left?.kind === 'fold' && onToggleFold ? (
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <button
                            type="button"
                            data-canvas-ui
                            title={
                              node.foldOpen
                                ? 'Hide the unwired setting inputs'
                                : 'Show every setting as an input you can wire, or drop a wire here to pick one'
                            }
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              onToggleFold(node.id)
                            }}
                            className={cn(
                              'flex min-w-0 items-center gap-1 transition-colors hover:text-accent cursor-pointer',
                              isDropTarget && hoveredTarget?.portId === FOLD_DROP_PORT ? 'text-ok' : 'text-dim'
                            )}
                          >
                            <FoldChevron className="h-3 w-3 shrink-0" />
                            {!node.foldTabs && <span className="truncate font-ui text-[10px] font-semibold">{node.foldLabel}</span>}
                          </button>
                          {node.foldTabs && onPickFoldTab && (
                            <NodeSettingTabs
                              tabs={node.foldTabs.map((t) => ({
                                id: t.id,
                                label: t.label,
                                compatible: Boolean(
                                  wireDraft &&
                                    wireDraft.fromNodeId !== node.id &&
                                    t.ports?.some((p) => !canConnect || canConnect(wireDraft.fromNodeId, wireDraft.fromPort, node.id, p.id))
                                ),
                                dropHover: isDropTarget && hoveredTarget?.portId === FOLD_DROP_PORT
                              }))}
                              value={node.foldOpen ? node.foldTab : undefined}
                              onPick={(tab) => onPickFoldTab(node.id, tab)}
                              onToggleActive={() => onToggleFold(node.id)}
                            />
                          )}
                        </div>
                      ) : (
                        <span />
                      )}

                      {/* Right channel: Named Output label (with `+` step button when ordered) OR draggable ordered step card */}
                      {outPort ? (
                        <div className="flex shrink-0 items-center gap-1">
                          {outPort.ordered && onAddOrderedStep && (
                            <button
                              type="button"
                              data-canvas-ui
                              title={`${outPort.addStepLabel ?? 'Add step'} · Spawn and connect a node in order`}
                              onPointerDown={(e) => onAddOrderedStep(e, node, outPort.id)}
                              className="flex h-5 items-center gap-0.5 border border-line/50 tone-well-70 px-1.5 font-ui text-[9.5px] font-semibold text-accent transition-colors hover:border-accent hover:text-ink cursor-pointer"
                            >
                              <Plus className="h-3 w-3 shrink-0" />
                              <span>{outPort.addStepLabel ?? 'Add'}</span>
                            </button>
                          )}
                          <PortLabel
                            port={outPort}
                            side="out"
                            onToggle={onTogglePortExpand ? () => onTogglePortExpand(node.id, outPort.id, 'out') : undefined}
                            onRemove={onRemoveDynamicOutput ? () => onRemoveDynamicOutput(node.id, outPort.id) : undefined}
                            onExpose={onTogglePortExposed && outPort.exposed !== undefined ? () => onTogglePortExposed(node.id, outPort.id) : undefined}
                          />
                        </div>
                      ) : stepRow ? (
                        (() => {
                          const portSteps = outgoingEdgesByPort.get(`${node.id}::${stepRow.port.id}`) ?? []
                          const targetNode = nodeMap.get(stepRow.edge.toNodeId)
                          const targetTitle = targetNode?.title ?? stepRow.edge.toNodeId
                          const activeDrag =
                            stepDrag && stepDrag.nodeId === node.id && stepDrag.portId === stepRow.port.id ? stepDrag : null
                          const isDragging = activeDrag?.edgeId === stepRow.edge.id
                          const dropIndicator =
                            activeDrag && !isDragging && activeDrag.overIdx === stepRow.stepIndex
                              ? activeDrag.overIdx < activeDrag.fromIdx
                                ? 'above'
                                : 'below'
                              : null
                          return (
                            <OrderedStepRow
                              stepIndex={stepRow.stepIndex}
                              stepCount={stepRow.stepCount}
                              targetTitle={targetTitle}
                              isDragging={isDragging}
                              dropIndicator={dropIndicator}
                              onStartDrag={(e) =>
                                startStepReorderDrag(
                                  e,
                                  node.id,
                                  stepRow.port.id,
                                  stepRow.edge.id,
                                  stepRow.stepIndex,
                                  portSteps,
                                  stepRow.edge.toNodeId
                                )
                              }
                              onSelectTarget={() => onSelectTargetNode(stepRow.edge.toNodeId)}
                              onMoveToBoundary={
                                onReorderPortEdges
                                  ? (where) => {
                                      const rest = portSteps.map((s) => s.id).filter((id) => id !== stepRow.edge.id)
                                      const nextIds = where === 'top' ? [stepRow.edge.id, ...rest] : [...rest, stepRow.edge.id]
                                      commitPortReorder(node.id, stepRow.port.id, nextIds)
                                    }
                                  : undefined
                              }
                              onDisconnect={() => onDisconnectEdge(stepRow.edge.id)}
                            />
                          )
                        })()
                      ) : (
                        <span />
                      )}
                    </div>
                  )
                })}

                {/* Ghost `+` Dynamic Output Row: click immediately adds a new output; drag wires/spawns! */}
                {node.addOutputLabel && onStartAddOutput && (
                  <button
                    type="button"
                    data-canvas-ui
                    style={{ height: NODE_PORT_ROW_HEIGHT }}
                    title={`Click to add "${node.addOutputLabel}" · Drag to connect`}
                    onPointerDown={(e) => onStartAddOutput(e, node)}
                    className="group/addport flex items-center justify-end gap-1.5 pl-3 pr-4 text-right text-tint-cyan/75 transition-colors hover:bg-tint-cyan/10 hover:text-tint-cyan cursor-pointer"
                  >
                    <Plus className="h-3 w-3 shrink-0" />
                    <span className="truncate font-ui text-[10px] font-semibold">
                      {node.addOutputLabel}
                    </span>
                  </button>
                )}
              </div>

              {/* Optional Inline Node Footer (e.g. "+ Add pin" on Sequence/Selector or "Open Sub-Graph ↗") */}
              {footerH > 0 && renderNodeFooter && !node.collapsed && (
                <div
                  data-canvas-ui
                  style={{ height: footerH }}
                  className="flex shrink-0 items-center border-t border-line/30 tone-well-40 px-2"
                >
                  {renderNodeFooter(node)}
                </div>
              )}
            </div>

            {/* Named Left-Edge Input Channel Sockets (when `node.inputs` has wireable ports) */}
            {hasNamedInputs &&
              !node.collapsed &&
              wireableInputs.map((port, idx) => {
                const tone = port.tone ?? 'default'
                const shape = port.shape ?? (port.flow === 'event' ? 'flow' : 'value')
                const portEdges = incoming.filter((ed) => (ed.toPort ? ed.toPort === port.id : idx === 0))
                const isPortHover = isDropTarget && hoveredTarget?.portId === port.id
                const viable = Boolean(
                  wireDraft &&
                    wireDraft.fromNodeId !== node.id &&
                    (!canConnect || canConnect(wireDraft.fromNodeId, wireDraft.fromPort, node.id, port.id))
                )
                const dimmed = Boolean(wireDraft && (wireDraft.fromNodeId === node.id || !viable))
                const centerY =
                  NODE_HEADER_HEIGHT +
                  bodyH +
                  5 +
                  (portRow.get(port.id) ?? idx) * NODE_PORT_ROW_HEIGHT +
                  Math.round(NODE_PORT_ROW_HEIGHT / 2)
                const baseTip = formatPortTooltip(port, 'in')
                const socketTitle =
                  portEdges.length > 0
                    ? `${baseTip}\nWired (${portEdges.length}) · Alt+Click or Right-Click to disconnect`
                    : `${baseTip}\nDrop a wire here to connect`
                return (
                  <PortSocket
                    key={port.id}
                    side="in"
                    shape={shape}
                    tone={tone}
                    wired={portEdges.length > 0}
                    top={centerY - 8}
                    title={socketTitle}
                    child={port.child}
                    preset={port.preset}
                    dropHover={isPortHover || (wireDrop?.nodeId === node.id && wireDrop.inPort === port.id)}
                    compatible={Boolean(wireDraft && viable)}
                    dimmed={dimmed}
                    onPointerDown={(e) => {
                      if (e.altKey && portEdges.length > 0) {
                        e.stopPropagation()
                        for (const ed of portEdges) onDisconnectEdge(ed.id)
                      }
                    }}
                    onContextMenu={(e) => {
                      if (!portEdges.length) return
                      e.preventDefault()
                      e.stopPropagation()
                      openMenu(
                        e,
                        port.label,
                        portEdges.map((ed) => {
                          const src = nodeMap.get(ed.fromNodeId)
                          return {
                            label: `Disconnect from "${src?.title || ed.fromNodeId}"`,
                            icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                            danger: true,
                            onSelect: () => onDisconnectEdge(ed.id)
                          }
                        })
                      )
                    }}
                  />
                )
              })}

            {/* Single Header Flow Input Socket (for flow-first Storyboard nodes where `node.inputs` is undefined or `headerInput` is true) */}
            {hasHeaderInput && (
              <PortSocket
                side="in"
                shape="flow"
                tone="alert"
                wired={incoming.length > 0}
                top={Math.round(NODE_HEADER_HEIGHT / 2) - 8}
                title={
                  incoming.length > 0
                    ? `Story Flow (${incoming.length} incoming) · Alt+Click or Right-Click to disconnect`
                    : 'Story Flow · Drop a wire here to run this step next'
                }
                dropHover={isDropTarget}
                compatible={Boolean(wireDraft && wireDraft.fromNodeId !== node.id)}
                dimmed={Boolean(wireDraft && wireDraft.fromNodeId === node.id)}
                onPointerDown={(e) => {
                  if (e.altKey && incoming.length > 0) {
                    e.stopPropagation()
                    for (const ed of incoming) onDisconnectEdge(ed.id)
                  }
                }}
                onContextMenu={(e) => {
                  if (!incoming.length) return
                  e.preventDefault()
                  e.stopPropagation()
                  openMenu(
                    e,
                    'Incoming Flow',
                    incoming.map((ed) => {
                      const src = nodeMap.get(ed.fromNodeId)
                      return {
                        label: `Disconnect from "${src?.title || ed.fromNodeId}"`,
                        icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                        danger: true,
                        onSelect: () => onDisconnectEdge(ed.id)
                      }
                    })
                  )
                }}
              />
            )}

            {/* Unclipped Interactive Output Port Sockets (Filled when wired, hollow when open; Alt+Click / Right-Click disconnects!) */}
            {(node.collapsed ? [] : node.outputs).map((port, idx) => {
              const tone = port.tone ?? 'default'
              const shape = port.shape ?? (port.flow === 'event' ? 'flow' : 'value')
              const portEdges = outgoingEdgesByPort.get(`${node.id}::${port.id}`) ?? []
              const rowIndex = outPortRow.get(port.id) ?? idx
              const centerY =
                NODE_HEADER_HEIGHT +
                bodyH +
                5 +
                rowIndex * NODE_PORT_ROW_HEIGHT +
                Math.round(NODE_PORT_ROW_HEIGHT / 2)
              const baseTip = formatPortTooltip(port, 'out')
              const socketTitle =
                portEdges.length > 0
                  ? `${baseTip}\nWired (${portEdges.length}) · Drag to wire or spawn, Alt+Click or Right-Click to disconnect`
                  : `${baseTip}\nDrag from "${port.label}" to connect or spawn a node`
              return (
                <PortSocket
                  key={port.id}
                  side="out"
                  shape={shape}
                  tone={tone}
                  wired={portEdges.length > 0}
                  top={centerY - 8}
                  title={socketTitle}
                  child={port.child}
                  dropHover={wireDrop?.nodeId === node.id && wireDrop.outPort === port.id}
                  dimmed={Boolean(wireDraft && wireDraft.fromNodeId !== node.id)}
                  onPointerDown={(e) => onStartWire(e, node, port.id, tone)}
                  onContextMenu={(e) => {
                    if (!portEdges.length) return
                    e.preventDefault()
                    e.stopPropagation()
                    const items: MenuItem[] =
                      portEdges.length === 1
                        ? [
                            {
                              label: `Disconnect "${port.label}"`,
                              icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                              danger: true,
                              onSelect: () => onDisconnectEdge(portEdges[0].id)
                            }
                          ]
                        : [
                            ...portEdges.map((ed, stepIdx) => {
                              const dst = nodeMap.get(ed.toNodeId)
                              return {
                                label: `Disconnect #${stepIdx + 1}: "${dst?.title || ed.toNodeId}"`,
                                icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                                danger: true,
                                onSelect: () => onDisconnectEdge(ed.id)
                              }
                            }),
                            { label: '', separator: true },
                            {
                              label: `Disconnect all (${portEdges.length})`,
                              icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                              danger: true,
                              onSelect: () => {
                                for (const ed of portEdges) onDisconnectEdge(ed.id)
                              }
                            }
                          ]
                    openMenu(e, port.label, items)
                  }}
                />
              )
            })}

            {/* Per-Step Right-Edge Wire Exit Anchors for Ordered Step Rows */}
            {!node.collapsed &&
              rightRows.map((row, rowIdx) => {
                if (row.kind !== 'step') return null
                const tone = row.port.tone ?? 'alert'
                const centerY =
                  NODE_HEADER_HEIGHT +
                  bodyH +
                  5 +
                  rowIdx * NODE_PORT_ROW_HEIGHT +
                  Math.round(NODE_PORT_ROW_HEIGHT / 2)
                return (
                  <span
                    key={`step_pin_${row.edge.id}`}
                    style={{ top: centerY - 4, background: TONE_STROKE[tone] }}
                    className="pointer-events-none absolute -right-[4px] z-20 h-2 w-2 border border-bg shadow-sm"
                  />
                )
              })}

            {/* Interactive Ghost `+` Dynamic Output Socket right on the edge! */}
            {node.addOutputLabel && onStartAddOutput && !node.collapsed && (
              <button
                type="button"
                data-canvas-ui
                title={`Click to add "${node.addOutputLabel}" · Drag to connect`}
                style={{
                  top:
                    NODE_HEADER_HEIGHT +
                    bodyH +
                    5 +
                    rowCount * NODE_PORT_ROW_HEIGHT +
                    Math.round(NODE_PORT_ROW_HEIGHT / 2) -
                    8
                }}
                onPointerDown={(e) => onStartAddOutput(e, node)}
                className="pointer-events-auto absolute -right-[8px] z-20 flex h-4 w-4 items-center justify-center rounded-full border-2 border-dashed border-tint-cyan bg-bg text-tint-cyan shadow-sm transition-transform hover:scale-125 hover:border-solid hover:bg-tint-cyan hover:text-bg cursor-pointer"
              >
                <Plus className="h-2.5 w-2.5 stroke-[3]" />
              </button>
            )}
            {/* Attached World-Space Node Overlay (e.g. live Scene Preview attached to node) */}
            {renderNodeAttachedOverlay && (() => {
              const overlayEl = renderNodeAttachedOverlay(node)
              if (!overlayEl) return null
              return (
                <div
                  style={{ left: w + 12, top: 0 }}
                  className="pointer-events-auto absolute z-40"
                >
                  {overlayEl}
                </div>
              )
            })()}
          </div>
        )
      })}
    </>
  )
}
