import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LayoutGrid, Minus, Play, Plus, Search, Trash2, Unlink, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { openMenu, type MenuItem } from '../ui'
import {
  CanvasEditorShell,
  CanvasStage2D,
  createCanvasStore,
  pickEntities2D,
  pickEntitiesInBox2D,
  useCanvasEditor,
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

interface QuickSpawnMenuState {
  screenX: number
  screenY: number
  worldPt: Point2D
  connectFrom?: { nodeId: string; portId: string; existingEdgeId?: string }
  /** When set, picking a node creates a brand-new dynamic output port on `nodeId` AND spawns + wires the new node! */
  addDynamicFrom?: { nodeId: string }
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
  onNodeDoubleClick?: (node: GraphNodeItem<TData>) => void
  extraNodeMenuItems?: (node: GraphNodeItem<TData>, selection: readonly string[]) => MenuItem[]
  renderNodeBody?: (node: GraphNodeItem<TData>) => ReactNode
  renderNodeFooter?: (node: GraphNodeItem<TData>) => ReactNode
  leftTitle?: string
  leftPanel?: ReactNode
  leftHeaderExtra?: ReactNode
  rightTitle?: string
  rightPanel?: ReactNode
  rightHeaderExtra?: ReactNode
  toolbarExtra?: ReactNode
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
  const store = useMemo(() => createCanvasStore({ editorId: props.editorId }), [props.editorId])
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
  onNodeDoubleClick,
  extraNodeMenuItems,
  renderNodeBody,
  renderNodeFooter,
  leftTitle = 'Nodes',
  leftPanel,
  leftHeaderExtra,
  rightTitle = 'Inspector',
  rightPanel,
  rightHeaderExtra,
  toolbarExtra,
  history,
  className
}: NodeGraphEditorProps<TData> & { store: ReturnType<typeof createCanvasStore> }) {
  const [dragDelta, setDragDelta] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null)
  const [wireDraft, setWireDraft] = useState<WireDraft | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null)
  const [paletteGroup, setPaletteGroup] = useState<string>('All')
  const [paletteQuery, setPaletteQuery] = useState('')
  const [spawnMenu, setSpawnMenu] = useState<QuickSpawnMenuState | null>(null)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const [selectionCount, setSelectionCount] = useState(0)
  const stageWrapRef = useRef<HTMLDivElement>(null)
  const lastEmittedPrimaryRef = useRef<string | null>(selectedNodeId)
  const onSelectNodeRef = useRef(onSelectNode)
  const onSelectNodesRef = useRef(onSelectNodes)
  onSelectNodeRef.current = onSelectNode
  onSelectNodesRef.current = onSelectNodes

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

  // Space opens the node list at the cursor.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const focused = document.activeElement as HTMLElement | null
      if (
        focused &&
        (focused.isContentEditable ||
          focused.tagName === 'INPUT' ||
          focused.tagName === 'TEXTAREA' ||
          focused.tagName === 'SELECT')
      ) {
        return
      }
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

  const templateGroups = useMemo(() => {
    const seen: string[] = []
    for (const tpl of templates) {
      if (tpl.group && !seen.includes(tpl.group)) seen.push(tpl.group)
    }
    return seen
  }, [templates])

  const filteredTemplates = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase()
    const activeG = paletteGroup !== 'All' && templateGroups.includes(paletteGroup) ? paletteGroup : 'All'
    return templates.filter((tpl) => {
      if (activeG !== 'All' && tpl.group !== activeG) return false
      if (!q) return true
      return (
        tpl.label.toLowerCase().includes(q) ||
        (tpl.description?.toLowerCase().includes(q) ?? false) ||
        (tpl.group?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [templates, templateGroups, paletteGroup, paletteQuery])

  const spawnTemplateAtCenter = (kind: string) => {
    const cam = store.getState().camera
    const rect = stageWrapRef.current?.getBoundingClientRect()
    const cx = rect ? (rect.width / 2 - cam.x) / Math.max(0.1, cam.zoom) - 120 : 160 + nodes.length * 40
    const cy = rect ? (rect.height / 2 - cam.y) / Math.max(0.1, cam.zoom) - 60 : 120 + (nodes.length % 4) * 30
    onAddNode(kind, { x: Math.round(cx), y: Math.round(cy) })
  }

  const defaultLeftPalette = (
    <div className="flex h-full min-h-0 flex-col">
      {/* Compact Search + Group Filter Chips */}
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/40 tone-well-40 p-2">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 h-3 w-3 text-faint" />
          <input
            value={paletteQuery}
            onChange={(e) => setPaletteQuery(e.target.value)}
            placeholder="Filter nodes…"
            className="h-7 w-full border border-line/55 tone-panel-80 pl-6 pr-6 font-ui text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
          {paletteQuery && (
            <button
              type="button"
              onClick={() => setPaletteQuery('')}
              className="absolute right-1.5 text-faint hover:text-ink cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        {templateGroups.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {['All', ...templateGroups].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setPaletteGroup(g)}
                className={cn(
                  'border px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 transition-colors cursor-pointer',
                  paletteGroup === g
                    ? 'border-accent bg-accent/18 text-ink'
                    : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
                )}
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Grouped Node List */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2">
        {(templateGroups.length > 1 ? templateGroups : ['All']).map((groupName) => {
          const items =
            groupName === 'All'
              ? filteredTemplates
              : filteredTemplates.filter((t) => t.group === groupName)
          if (!items.length) return null
          return (
            <div key={groupName} className="flex flex-col gap-1">
              {groupName !== 'All' && (
                <div className="flex items-center justify-between px-0.5 font-label text-[9.5px] font-bold caps-10 text-faint">
                  <span>{groupName}</span>
                  <span className="font-data text-[9px]">{items.length}</span>
                </div>
              )}
              {items.map((tpl) => (
                <button
                  key={tpl.kind}
                  type="button"
                  onClick={() => spawnTemplateAtCenter(tpl.kind)}
                  className={cn(
                    'shell-slate flex items-start gap-2 border-l-2 px-2 py-1.5 text-left transition-all hover:-translate-y-0.5 hover:border-accent cursor-pointer',
                    TONE_BORDER[tpl.tone ?? 'default']
                  )}
                >
                  <span className="mt-0.5 shrink-0 text-accent">{tpl.icon ?? <Plus className="h-3.5 w-3.5" />}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-display text-[11.5px] font-bold text-ink">{tpl.label}</span>
                    {tpl.description && <span className="line-clamp-2 text-[10px] leading-snug text-dim">{tpl.description}</span>}
                  </span>
                </button>
              ))}
            </div>
          )
        })}
        {filteredTemplates.length === 0 && (
          <div className="py-6 text-center text-[11px] text-faint">No matching nodes.</div>
        )}
      </div>
    </div>
  )

  return (
    <CanvasEditorShell
      editorId={editorId}
      store={store}
      commands={commands}
      history={history}
      leftTitle={leftTitle}
      leftPanel={leftPanel ?? defaultLeftPalette}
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
            <div data-canvas-ui className="pointer-events-auto absolute left-3 top-3 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={runAutoLayout}
                title="Arrange nodes cleanly left-to-right"
                className="shell-slate flex h-8 items-center gap-1.5 px-2.5 font-ui text-[11.5px] font-semibold text-ink hover:text-accent cursor-pointer"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-accent" />
                Auto Layout
              </button>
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
            renderNodeBody={renderNodeBody}
            renderNodeFooter={renderNodeFooter}
          />
        </CanvasStage2D>

        {/* Cursor-Anchored Searchable Quick-Add Node Menu (Right-click, wire-drop, OR `+` dynamic output socket!) */}
        {spawnMenu && (
          <SearchableNodeSpawnMenu
            state={spawnMenu}
            stageRef={stageWrapRef}
            templates={templates}
            groups={templateGroups}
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

function SearchableNodeSpawnMenu({
  state,
  stageRef,
  templates,
  groups,
  onDisconnectExisting,
  onAddEmptyPin,
  onPick,
  onClose
}: {
  state: QuickSpawnMenuState
  stageRef: React.RefObject<HTMLDivElement | null>
  templates: readonly GraphNodeTemplate[]
  groups: readonly string[]
  onDisconnectExisting?: () => void
  onAddEmptyPin?: () => void
  onPick: (kind: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const g = group !== 'All' && groups.includes(group) ? group : 'All'
    return templates.filter((tpl) => {
      if (g !== 'All' && tpl.group !== g) return false
      if (!q) return true
      return (
        tpl.label.toLowerCase().includes(q) ||
        tpl.kind.toLowerCase().includes(q) ||
        (tpl.description?.toLowerCase().includes(q) ?? false) ||
        (tpl.group?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [templates, groups, query, group])

  useEffect(() => {
    setActiveIdx(0)
  }, [query, group])

  const menuW = 300
  const menuMaxH = 380
  const rect = stageRef.current?.getBoundingClientRect()
  const maxX = Math.max(8, (rect?.width ?? 900) - menuW - 12)
  const maxY = Math.max(8, (rect?.height ?? 600) - menuMaxH - 12)
  const left = Math.max(8, Math.min(state.screenX, maxX))
  const top = Math.max(8, Math.min(state.screenY, maxY))

  return (
    <div
      data-canvas-ui
      style={{ left, top, width: menuW, maxHeight: menuMaxH }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          setActiveIdx((i) => (matches.length ? (i + 1) % matches.length : 0))
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          setActiveIdx((i) => (matches.length ? (i - 1 + matches.length) % matches.length : 0))
        } else if (e.key === 'Enter' && matches[activeIdx]) {
          e.preventDefault()
          onPick(matches[activeIdx].kind)
        }
      }}
      className="shell-slate absolute z-50 flex flex-col overflow-hidden border border-accent/50 shadow-2xl"
    >
      <div className="flex flex-col gap-1.5 border-b border-line/40 tone-well-80 p-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
            {state.addDynamicFrom
              ? 'Add Output & Connect New Node'
              : state.connectFrom
                ? 'Connect to New Node'
                : 'Add Node'}
          </span>
          <button type="button" onClick={onClose} className="text-faint hover:text-ink cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes… (Enter to add)"
            className="h-8 w-full border border-line/60 tone-panel-90 pl-7 pr-7 font-ui text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="absolute right-2 text-faint hover:text-ink cursor-pointer">
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {groups.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {['All', ...groups].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={cn(
                  'border px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 cursor-pointer',
                  group === g ? 'border-accent bg-accent/18 text-ink' : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
                )}
              >
                {g}
              </button>
            ))}
          </div>
        )}

        {onDisconnectExisting && (
          <button
            type="button"
            onClick={onDisconnectExisting}
            className="flex h-7 items-center justify-center gap-1.5 border border-alert/50 bg-alert/12 font-ui text-[11px] font-semibold text-alert hover:bg-alert/20 cursor-pointer"
          >
            <Unlink className="h-3 w-3" />
            Disconnect existing wire
          </button>
        )}
        {onAddEmptyPin && (
          <button
            type="button"
            onClick={onAddEmptyPin}
            className="flex h-7 items-center justify-center gap-1.5 border border-tint-cyan/50 bg-tint-cyan/12 font-ui text-[11px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Add empty output pin only
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
        {matches.map((tpl, idx) => (
          <button
            key={tpl.kind}
            type="button"
            onMouseEnter={() => setActiveIdx(idx)}
            onClick={() => onPick(tpl.kind)}
            className={cn(
              'flex items-start gap-2 border-l-2 px-2 py-1.5 text-left transition-colors cursor-pointer',
              TONE_BORDER[tpl.tone ?? 'default'],
              idx === activeIdx ? 'bg-accent/18 text-ink' : 'hover:bg-ink/5 text-ink/90'
            )}
          >
            <span className="mt-0.5 shrink-0 text-accent">{tpl.icon ?? <Plus className="h-3.5 w-3.5" />}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-display text-[11.5px] font-bold text-ink">{tpl.label}</span>
                {tpl.group && <span className="shrink-0 font-label text-[8.5px] caps-6 text-faint">{tpl.group}</span>}
              </span>
              {tpl.description && <span className="line-clamp-1 text-[10px] text-dim">{tpl.description}</span>}
            </span>
          </button>
        ))}
        {matches.length === 0 && (
          <div className="py-5 text-center text-[11px] text-faint">No matching nodes.</div>
        )}
      </div>
    </div>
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
            className="absolute overflow-visible select-none"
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
                className="flex shrink-0 items-center justify-between gap-2 border-b border-line/35 px-3"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  {isEntry && (
                    <span title="Entry Node" className="inline-flex h-4 w-4 shrink-0 items-center justify-center bg-ok/20 text-ok">
                      <Play className="h-2.5 w-2.5 fill-current" />
                    </span>
                  )}
                  <span className="truncate font-display text-[12.5px] font-bold text-ink">{node.title}</span>
                </div>
                {node.badge && (
                  <span className="shrink-0 font-data text-[9.5px] font-bold text-dim">{node.badge}</span>
                )}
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
          </div>
        )
      })}
    </>
  )
}
