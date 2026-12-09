import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ClipboardPaste, Copy, LayoutGrid, Minus, Play, Plus, Redo2, SlidersHorizontal, Trash2, Undo2, Unlink, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { openMenu, type MenuItem } from '../ui'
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
  graphContentBounds,
  inputPortPoint,
  measureBodyHeight,
  measureFooterHeight,
  measureNodeHeight,
  measureNodeWidth,
  NODE_HEADER_HEIGHT,
  NODE_PORT_ROW_HEIGHT,
  outputPortPoint
} from './layout'
import { NodeSpawnMenu, type QuickSpawnMenuState } from './NodeSpawnMenu'
import type { GraphEdgeItem, GraphNodeItem, GraphNodeTemplate, GraphPortTone } from './types'

const TONE_BORDER: Record<GraphPortTone, string> = {
  default: 'border-l-dim',
  accent: 'border-l-accent',
  ok: 'border-l-ok',
  alert: 'border-l-alert',
  cyan: 'border-l-tint-cyan'
}

const TONE_SOCKET_EMPTY: Record<GraphPortTone, string> = {
  default: 'border-dim bg-bg hover:border-ink hover:bg-ink',
  accent: 'border-accent bg-bg hover:bg-accent',
  ok: 'border-ok bg-bg hover:bg-ok',
  alert: 'border-alert bg-bg hover:bg-alert',
  cyan: 'border-tint-cyan bg-bg hover:bg-tint-cyan'
}

const TONE_SOCKET_FILLED: Record<GraphPortTone, string> = {
  default: 'border-ink bg-ink hover:border-alert hover:bg-alert',
  accent: 'border-accent bg-accent hover:border-alert hover:bg-alert',
  ok: 'border-ok bg-ok hover:border-alert hover:bg-alert',
  alert: 'border-alert bg-alert hover:brightness-125',
  cyan: 'border-tint-cyan bg-tint-cyan hover:border-alert hover:bg-alert'
}

const TONE_STROKE: Record<GraphPortTone, string> = {
  default: 'var(--color-dim)',
  accent: 'var(--color-accent)',
  ok: 'var(--color-ok)',
  alert: 'var(--color-alert)',
  cyan: 'var(--color-tint-cyan)'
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
  onConnect: (fromNodeId: string, fromPort: string, toNodeId: string) => void
  onDisconnect: (edgeId: string) => void
  /** Spawn a new node; optionally returns the newly created node ID so wire-drop spawning can auto-connect immediately! */
  onAddNode: (kind: string, at: Point2D, autoConnectFrom?: { fromNodeId: string; fromPort: string }) => string | void
  /**
   * Called when the user clicks or drops a wire from a node's ghost `+` dynamic output socket.
   * When `spawnAndConnect` is supplied, atomically adds the new output port, creates that node, and connects them.
   */
  onAddDynamicOutput?: (nodeId: string, spawnAndConnect?: { kind: string; at: Point2D }) => string | void
  /** Called when the user drags from a node's ghost `+` output socket onto an existing target node. */
  onConnectNewDynamicOutput?: (fromNodeId: string, toNodeId: string) => void
  /** Called when the user clicks the remove button on a removable dynamic output port. */
  onRemoveDynamicOutput?: (nodeId: string, portId: string) => void
  onDeleteNodes: (ids: readonly string[]) => void
  /** Initial saved camera viewport restored when opening this graph. */
  initialCamera?: Camera2D | null
  /** Fired (debounced) whenever the user pans or zooms the graph camera. */
  onCameraChange?: (camera: Camera2D) => void
  /** Copy 1 or more selected nodes (and their internal connections) to clipboard. */
  onCopyNodes?: (ids: readonly string[]) => void
  /** Paste copied nodes at the given world point (or offset if omitted); returns newly created IDs to select. */
  onPasteNodes?: (atWorld?: Point2D | null) => readonly string[] | void
  /** Duplicate 1 or more selected nodes (and their internal connections) in place; returns newly created IDs. */
  onDuplicateNodes?: (ids: readonly string[]) => readonly string[] | void
  /** Whether a copied node/group payload is currently available to paste. */
  canPaste?: boolean
  onNodeDoubleClick?: (node: GraphNodeItem<TData>) => void
  onEditNode?: (node: GraphNodeItem<TData>) => void
  extraNodeMenuItems?: (node: GraphNodeItem<TData>, selection: readonly string[]) => MenuItem[]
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
  toolbarExtra?: ReactNode
  canvasOverlayExtra?: ReactNode
  history?: CanvasHistory
  className?: string
}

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
  onDisconnect,
  onAddNode,
  onAddDynamicOutput,
  onConnectNewDynamicOutput,
  onRemoveDynamicOutput,
  onDeleteNodes,
  initialCamera,
  onCameraChange,
  onCopyNodes,
  onPasteNodes,
  onDuplicateNodes,
  canPaste = false,
  onNodeDoubleClick,
  onEditNode,
  extraNodeMenuItems,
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
  toolbarExtra,
  canvasOverlayExtra,
  history,
  className
}: NodeGraphEditorProps<TData> & { store: ReturnType<typeof createCanvasStore> }) {
  const [dragDelta, setDragDelta] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null)
  const [wireDraft, setWireDraft] = useState<WireDraft | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null)
  const [spawnMenu, setSpawnMenu] = useState<QuickSpawnMenuState | null>(null)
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
        bounds: { x: n.x, y: n.y, w: measureNodeWidth(n), h: measureNodeHeight(n) },
        selectable: true,
        draggable: true,
        resizable: false
      })),
    [nodes, selectedNodeId]
  )

  const picker = useMemo<CanvasPicker>(
    () => ({
      pickAt: (_screenPt, worldPt, opts) => pickEntities2D(entities, worldPt, opts),
      pickInBox: (worldRect, opts) => pickEntitiesInBox2D(entities, worldRect, opts)
    }),
    [entities]
  )

  const contentBounds = useMemo(() => graphContentBounds(nodes), [nodes])
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])

  const offsetOf = (id: string): Point2D =>
    dragDelta && dragDelta.ids.has(id) ? { x: dragDelta.dx, y: dragDelta.dy } : { x: 0, y: 0 }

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

    // Alt+Click output socket immediately severs its wire!
    const existingEdge = edges.find((ed) => ed.fromNodeId === node.id && ed.fromPort === portId)
    if (e.altKey) {
      if (existingEdge) onDisconnect(existingEdge.id)
      return
    }

    setSpawnMenu(null)
    const fromWorld = outputPortPoint(node, portId, offsetOf(node.id))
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
        const w = measureNodeWidth(candidate)
        const h = measureNodeHeight(candidate)
        const inPt = inputPortPoint(candidate)
        const nearSocket = Math.hypot(wPt.x - inPt.x, wPt.y - inPt.y) <= 28
        const insideCard =
          wPt.x >= candidate.x - 10 && wPt.x <= candidate.x + w && wPt.y >= candidate.y - 6 && wPt.y <= candidate.y + h
        if (nearSocket || insideCard) return candidate.id
      }
      return null
    }

    setWireDraft({ fromNodeId: node.id, fromPort: portId, tone, fromWorld, currentWorld: fromWorld })

    const onMove = (ev: PointerEvent) => {
      const pt = toWorld(ev.clientX, ev.clientY)
      setWireDraft((prev) => (prev ? { ...prev, currentWorld: pt } : null))
      setHoveredTargetNodeId(findTargetNodeAt(pt))
    }

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      const pt = toWorld(ev.clientX, ev.clientY)
      const targetId = findTargetNodeAt(pt)
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY)
      setWireDraft(null)
      setHoveredTargetNodeId(null)

      if (targetId && targetId !== node.id) {
        onConnect(node.id, portId, targetId)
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
            connectFrom: { nodeId: node.id, portId, existingEdgeId: existingEdge?.id }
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
    const fromWorld = addOutputPortPoint(node, offsetOf(node.id))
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
        const ch = measureNodeHeight(candidate)
        const inPt = inputPortPoint(candidate)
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
      setHoveredTargetNodeId(findTargetNodeAt(pt))
    }

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setWireDraft(null)
      setHoveredTargetNodeId(null)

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
        shortcut: 'Delete',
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
        shortcut: 'Backspace',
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
    const nextPositions = autoLayoutGraph(nodes, edges, entryNodeId)
    if (Object.keys(nextPositions).length) onMoveNodes(nextPositions)
  }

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

  // Space opens the node list at the cursor; Ctrl+C / Ctrl+V / Ctrl+D handle node & group copy/paste/duplicate.
  useEffect(() => {
    const isEditableTarget = (el: HTMLElement | null): boolean =>
      Boolean(
        el &&
          (el.isContentEditable ||
            el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.closest('.cm-editor'))
      )

    const onKeyDown = (e: KeyboardEvent) => {
      const focused = document.activeElement as HTMLElement | null
      if (isEditableTarget(focused)) return

      const mod = e.ctrlKey || e.metaKey
      if (mod && !e.altKey && !e.repeat) {
        const key = e.key.toLowerCase()
        if (key === 'c' && onCopyNodesRef.current) {
          const sel = store.getState().selection
          if (sel.length > 0) {
            e.preventDefault()
            onCopyNodesRef.current(sel)
          }
          return
        }
        if (key === 'v' && onPasteNodesRef.current) {
          const rect = stageWrapRef.current?.getBoundingClientRect()
          const cursor = cursorRef.current
          let atWorld: Point2D | null = null
          if (
            rect &&
            cursor &&
            cursor.x >= rect.left &&
            cursor.x <= rect.right &&
            cursor.y >= rect.top &&
            cursor.y <= rect.bottom
          ) {
            const cam = store.getState().camera
            const zoom = Math.max(0.05, cam.zoom)
            atWorld = {
              x: Math.round((cursor.x - rect.left - cam.x) / zoom),
              y: Math.round((cursor.y - rect.top - cam.y) / zoom)
            }
          }
          const created = onPasteNodesRef.current(atWorld)
          if (created && created.length > 0) {
            e.preventDefault()
            store.getState().setSelection([...created])
          }
          return
        }
        if (key === 'd' && onDuplicateNodesRef.current) {
          const sel = store.getState().selection
          if (sel.length > 0) {
            e.preventDefault()
            const created = onDuplicateNodesRef.current(sel)
            if (created && created.length > 0) store.getState().setSelection([...created])
          }
          return
        }
      }

      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const rect = stageWrapRef.current?.getBoundingClientRect()
      if (!rect) return
      const cursor = cursorRef.current
      const clientX = cursor ? cursor.x : rect.left + rect.width / 2
      const clientY = cursor ? cursor.y : rect.top + rect.height / 2
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return
      e.preventDefault()
      const cam = store.getState().camera
      const zoom = Math.max(0.05, cam.zoom)
      setSpawnMenu({
        screenX: clientX - rect.left,
        screenY: clientY - rect.top,
        worldPt: {
          x: Math.round((clientX - rect.left - cam.x) / zoom),
          y: Math.round((clientY - rect.top - cam.y) / zoom)
        }
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store])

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
          }}
          onAbortDrag={() => setDragDelta(null)}
          onCommitDrag={(ids, delta) => {
            setDragDelta(null)
            if (Math.abs(delta.x) < 1 && Math.abs(delta.y) < 1) return
            const next: Record<string, Point2D> = {}
            for (const id of ids) {
              const n = nodeMap.get(id)
              if (n) next[id] = { x: Math.round(n.x + delta.x), y: Math.round(n.y + delta.y) }
            }
            if (Object.keys(next).length) onMoveNodes(next)
          }}
          overlay={
            <>
              <div data-canvas-ui data-slate-avoid="top" className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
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
              {canvasOverlayExtra}
            </>
          }
        >
          <NodeGraphCanvasLayers
            nodes={nodes}
            edges={edges}
            entryNodeId={entryNodeId}
            nodeMap={nodeMap}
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
            hoveredTargetNodeId={hoveredTargetNodeId}
            wireDraft={wireDraft}
            onStartWire={startWireDrag}
            onStartAddOutput={onAddDynamicOutput ? startAddOutputWire : undefined}
            onRemoveDynamicOutput={onRemoveDynamicOutput}
            onNodeDoubleClick={onNodeDoubleClick}
            onEditNode={onEditNode}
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
            onPick={(kind) => {
              if (spawnMenu.addDynamicFrom && onAddDynamicOutput) {
                onAddDynamicOutput(spawnMenu.addDynamicFrom.nodeId, { kind, at: spawnMenu.worldPt })
                setSpawnMenu(null)
                return
              }
              const autoFrom = spawnMenu.connectFrom
                ? { fromNodeId: spawnMenu.connectFrom.nodeId, fromPort: spawnMenu.connectFrom.portId }
                : undefined
              const createdId = onAddNode(kind, spawnMenu.worldPt, autoFrom)
              if (createdId && autoFrom) {
                onConnect(autoFrom.fromNodeId, autoFrom.fromPort, createdId)
              }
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
  offsetOf,
  selectedEdgeId,
  hoveredEdgeId,
  onHoverEdge,
  onSelectEdge,
  onDisconnectEdge,
  hoveredTargetNodeId,
  wireDraft,
  onStartWire,
  onStartAddOutput,
  onRemoveDynamicOutput,
  onNodeDoubleClick,
  onEditNode,
  renderNodeHeaderExtra,
  renderNodeAttachedOverlay,
  renderNodeBody,
  renderNodeFooter
}: {
  nodes: readonly GraphNodeItem<TData>[]
  edges: readonly GraphEdgeItem[]
  entryNodeId?: string
  nodeMap: Map<string, GraphNodeItem<TData>>
  offsetOf: (id: string) => Point2D
  selectedEdgeId: string | null
  hoveredEdgeId: string | null
  onHoverEdge: (id: string | null) => void
  onSelectEdge: (id: string | null) => void
  onDisconnectEdge: (id: string) => void
  hoveredTargetNodeId: string | null
  wireDraft: WireDraft | null
  onStartWire: (e: React.PointerEvent, node: GraphNodeItem<TData>, portId: string, tone: GraphPortTone) => void
  onStartAddOutput?: (e: React.PointerEvent, node: GraphNodeItem<TData>) => void
  onRemoveDynamicOutput?: (nodeId: string, portId: string) => void
  onNodeDoubleClick?: (node: GraphNodeItem<TData>) => void
  onEditNode?: (node: GraphNodeItem<TData>) => void
  renderNodeHeaderExtra?: (node: GraphNodeItem<TData>, isSelected: boolean) => ReactNode
  renderNodeAttachedOverlay?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeBody?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeFooter?: (node: GraphNodeItem<TData>) => ReactNode
}) {
  const selection = useCanvasEditor((s) => s.selection)
  const selectedSet = useMemo(() => new Set(selection), [selection])

  // Pre-index edges for O(1) connected-socket & target-name lookups
  const outgoingEdgeMap = useMemo(() => {
    const map = new Map<string, GraphEdgeItem>()
    for (const ed of edges) {
      map.set(`${ed.fromNodeId}::${ed.fromPort}`, ed)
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
          const fromPt = outputPortPoint(fromNode, edge.fromPort, offsetOf(fromNode.id))
          const toPt = inputPortPoint(toNode, offsetOf(toNode.id))
          const d = bezierWirePath(fromPt, toPt)
          const mid = bezierWireMidpoint(fromPt, toPt)
          const isSelected = selectedEdgeId === edge.id
          const isHovered = hoveredEdgeId === edge.id
          const stroke = isSelected
            ? 'var(--color-accent)'
            : isHovered
              ? 'var(--color-alert)'
              : TONE_STROKE[portSpec?.tone ?? 'default']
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
                  openMenu(e, 'Wire', [
                    {
                      label: `Disconnect (${fromNode.title} → ${toNode.title})`,
                      icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                      danger: true,
                      onSelect: () => onDisconnectEdge(edge.id)
                    }
                  ])
                }}
              />
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={isSelected || isHovered ? 3.2 : 2.2}
                strokeLinecap="round"
                opacity={isSelected || isHovered ? 1 : 0.85}
              />
              <circle cx={toPt.x} cy={toPt.y} r={3.5} fill={stroke} />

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

      {/* Visual Node Cards Layer */}
      {nodes.map((node) => {
        const off = offsetOf(node.id)
        const w = measureNodeWidth(node)
        const bodyH = measureBodyHeight(node)
        const footerH = measureFooterHeight(node)
        const h = measureNodeHeight(node)
        const isSelected = selectedSet.has(node.id)
        const isDropTarget = hoveredTargetNodeId === node.id
        const isEntry = node.isEntry || node.id === entryNodeId
        const incoming = incomingEdgesMap.get(node.id) ?? []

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
                  {isEntry && (
                    <span title="Entry Node" className="inline-flex h-4 w-4 shrink-0 items-center justify-center bg-ok/20 text-ok">
                      <Play className="h-2.5 w-2.5 fill-current" />
                    </span>
                  )}
                  <span className="truncate font-display text-[12.5px] font-bold text-ink">{node.title}</span>
                </div>
                <div className="pointer-events-auto flex shrink-0 items-center gap-1">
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
              {bodyH > 0 && (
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

              {/* Typed Output Port Rows (shows connected target, hover disconnect/remove, & ghost `+` output row!) */}
              <div className={cn('flex flex-col py-1', bodyH > 0 && 'border-t border-line/25')}>
                {node.outputs.map((port) => {
                  const edge = outgoingEdgeMap.get(`${node.id}::${port.id}`)
                  const targetNode = edge ? nodeMap.get(edge.toNodeId) : null
                  return (
                    <div
                      key={port.id}
                      style={{ height: NODE_PORT_ROW_HEIGHT }}
                      className="group/port flex items-center justify-between gap-2 pl-3 pr-4"
                    >
                      {edge && targetNode ? (
                        <div className="flex min-w-0 items-center gap-1">
                          <button
                            type="button"
                            data-canvas-ui
                            title={`Disconnect "${port.label}" → "${targetNode.title}"`}
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              onDisconnectEdge(edge.id)
                            }}
                            className="flex h-4 w-4 shrink-0 items-center justify-center text-faint opacity-0 transition-opacity group-hover/port:opacity-100 hover:text-alert cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                          <span className="truncate font-ui text-[9.5px] text-faint">→ {targetNode.title}</span>
                        </div>
                      ) : (
                        <span />
                      )}
                      <div className="flex shrink-0 items-center gap-1">
                        {port.removable && onRemoveDynamicOutput && (
                          <button
                            type="button"
                            data-canvas-ui
                            title={`Remove "${port.label}" output`}
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              onRemoveDynamicOutput(node.id, port.id)
                            }}
                            className="flex h-4 w-4 shrink-0 items-center justify-center text-faint opacity-0 transition-opacity group-hover/port:opacity-100 hover:text-alert cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                        )}
                        <span className="truncate font-ui text-[10.5px] font-semibold text-ink/90">
                          {port.label}
                        </span>
                      </div>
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
              {footerH > 0 && renderNodeFooter && (
                <div
                  data-canvas-ui
                  style={{ height: footerH }}
                  className="flex shrink-0 items-center border-t border-line/30 tone-well-40 px-2"
                >
                  {renderNodeFooter(node)}
                </div>
              )}
            </div>

            {/* Interactive Input Port Socket (Alt+Click or Right-Click disconnects incoming wires!) */}
            <button
              type="button"
              data-canvas-ui
              title={
                incoming.length > 0
                  ? `Connected (${incoming.length}) · Alt+Click or Right-Click to disconnect`
                  : 'Drop wire here to connect'
              }
              style={{ top: Math.round(NODE_HEADER_HEIGHT / 2) - 8 }}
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
                  'Input Socket',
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
              className={cn(
                'pointer-events-auto absolute -left-[8px] z-20 h-4 w-4 rounded-full border-2 transition-transform',
                isDropTarget
                  ? 'scale-125 border-ok bg-ok'
                  : incoming.length > 0
                    ? 'border-ink bg-ink hover:scale-110 hover:border-alert hover:bg-alert cursor-pointer'
                    : 'border-dim bg-bg'
              )}
            />

            {/* Unclipped Interactive Output Port Sockets (Filled when wired, hollow when open; Alt+Click / Right-Click disconnects!) */}
            {node.outputs.map((port, idx) => {
              const tone = port.tone ?? 'default'
              const edge = outgoingEdgeMap.get(`${node.id}::${port.id}`)
              const centerY =
                NODE_HEADER_HEIGHT +
                bodyH +
                5 +
                idx * NODE_PORT_ROW_HEIGHT +
                Math.round(NODE_PORT_ROW_HEIGHT / 2)
              return (
                <button
                  key={port.id}
                  type="button"
                  data-canvas-ui
                  title={
                    edge
                      ? `"${port.label}" (wired) · Drag to rewire/spawn, Alt+Click or Right-Click to disconnect`
                      : `Drag from "${port.label}" to connect or spawn a node`
                  }
                  style={{ top: centerY - 8 }}
                  onPointerDown={(e) => onStartWire(e, node, port.id, tone)}
                  onContextMenu={(e) => {
                    if (!edge) return
                    e.preventDefault()
                    e.stopPropagation()
                    openMenu(e, port.label, [
                      {
                        label: `Disconnect "${port.label}"`,
                        icon: <Unlink className="h-3.5 w-3.5 text-alert" />,
                        danger: true,
                        onSelect: () => onDisconnectEdge(edge.id)
                      }
                    ])
                  }}
                  className={cn(
                    'pointer-events-auto absolute -right-[8px] z-20 h-4 w-4 rounded-full border-2 shadow-sm transition-transform hover:scale-125 cursor-crosshair',
                    edge ? TONE_SOCKET_FILLED[tone] : TONE_SOCKET_EMPTY[tone]
                  )}
                />
              )
            })}

            {/* Interactive Ghost `+` Dynamic Output Socket right on the edge! */}
            {node.addOutputLabel && onStartAddOutput && (
              <button
                type="button"
                data-canvas-ui
                title={`Click to add "${node.addOutputLabel}" · Drag to connect`}
                style={{
                  top:
                    NODE_HEADER_HEIGHT +
                    bodyH +
                    5 +
                    node.outputs.length * NODE_PORT_ROW_HEIGHT +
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
