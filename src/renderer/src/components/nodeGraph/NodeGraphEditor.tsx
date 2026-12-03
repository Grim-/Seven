import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LayoutGrid, Play, Plus, Trash2 } from 'lucide-react'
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
  autoLayoutGraph,
  bezierWirePath,
  graphContentBounds,
  inputPortPoint,
  measureNodeHeight,
  measureNodeWidth,
  NODE_BODY_BASE_HEIGHT,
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

const TONE_SOCKET: Record<GraphPortTone, string> = {
  default: 'border-dim bg-bg hover:border-ink hover:bg-ink',
  accent: 'border-accent bg-bg hover:bg-accent',
  ok: 'border-ok bg-bg hover:bg-ok',
  alert: 'border-alert bg-bg hover:bg-alert',
  cyan: 'border-tint-cyan bg-bg hover:bg-tint-cyan'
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
  onMoveNodes: (positions: Record<string, Point2D>) => void
  onConnect: (fromNodeId: string, fromPort: string, toNodeId: string) => void
  onDisconnect: (edgeId: string) => void
  onAddNode: (kind: string, at: Point2D) => void
  onDeleteNodes: (ids: readonly string[]) => void
  renderNodeBody?: (node: GraphNodeItem<TData>) => ReactNode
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
 * and `CanvasStage2D` (FSM pan/zoom, marquee multi-select, atomic drag preview/commit,
 * typed port sockets, live cubic Bézier wire drawing, right-click node spawning, auto-layout).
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
  onMoveNodes,
  onConnect,
  onDisconnect,
  onAddNode,
  onDeleteNodes,
  renderNodeBody,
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
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null)
  const stageWrapRef = useRef<HTMLDivElement>(null)

  // Sync external selectedNodeId -> CanvasEditorStore only when idle so active drags are never interrupted
  useEffect(() => {
    const st = store.getState()
    if (st.fsm.kind !== 'idle') return
    const cur = st.selection
    if (selectedNodeId && (cur.length !== 1 || cur[0] !== selectedNodeId)) {
      st.setSelection([selectedNodeId])
    } else if (!selectedNodeId && cur.length > 0) {
      st.setSelection([])
    }
  }, [selectedNodeId, store])

  useEffect(() => {
    return store.subscribe((state, prev) => {
      if (state.selection === prev.selection) return
      const nextId = state.selection[0] ?? null
      if (nextId !== selectedNodeId) {
        setSelectedEdgeId(null)
        onSelectNode(nextId)
      }
    })
  }, [store, selectedNodeId, onSelectNode])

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

  // Live wire dragging from output port socket to any node input socket
  const startWireDrag = (
    e: React.PointerEvent,
    node: GraphNodeItem<TData>,
    portId: string,
    tone: GraphPortTone
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const fromWorld = outputPortPoint(node, portId, offsetOf(node.id))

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
        const nearSocket = Math.hypot(wPt.x - inPt.x, wPt.y - inPt.y) <= 26
        const insideCard = wPt.x >= candidate.x - 10 && wPt.x <= candidate.x + w && wPt.y >= candidate.y - 6 && wPt.y <= candidate.y + h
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
      setWireDraft(null)
      setHoveredTargetNodeId(null)
      if (targetId && targetId !== node.id) {
        onConnect(node.id, portId, targetId)
      }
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
    const synthetic = {
      clientX: args.screenPt.x,
      clientY: args.screenPt.y,
      preventDefault: () => undefined,
      stopPropagation: () => undefined
    }
    if (hitId) {
      const node = nodeMap.get(hitId)
      const items: MenuItem[] = [
        {
          label: `Delete "${node?.title || hitId}"`,
          icon: <Trash2 className="h-3.5 w-3.5 text-alert" />,
          danger: true,
          onSelect: () => onDeleteNodes([hitId])
        }
      ]
      openMenu(synthetic, node?.title || 'Node', items)
      return
    }
    const items: MenuItem[] = templates.map((tpl) => ({
      label: `Add ${tpl.label}`,
      icon: tpl.icon ?? <Plus className="h-3.5 w-3.5 text-accent" />,
      onSelect: () => onAddNode(tpl.kind, { x: Math.round(args.worldPt.x), y: Math.round(args.worldPt.y) })
    }))
    openMenu(synthetic, 'Add Node', items)
  }

  const defaultLeftPalette = (
    <div className="flex flex-col gap-1.5 p-2.5">
      <div className="mb-1 text-[11px] text-dim">Click to drop a node on the canvas, or right-click anywhere on the graph.</div>
      {templates.map((tpl) => (
        <button
          key={tpl.kind}
          type="button"
          onClick={() => {
            const cam = store.getState().camera
            const rect = stageWrapRef.current?.getBoundingClientRect()
            const cx = rect ? (rect.width / 2 - cam.x) / Math.max(0.1, cam.zoom) - 120 : 160 + nodes.length * 40
            const cy = rect ? (rect.height / 2 - cam.y) / Math.max(0.1, cam.zoom) - 60 : 120 + (nodes.length % 4) * 30
            onAddNode(tpl.kind, { x: Math.round(cx), y: Math.round(cy) })
          }}
          className={cn(
            'shell-slate flex items-start gap-2 border-l-2 px-2.5 py-2 text-left transition-all hover:-translate-y-0.5 hover:border-accent cursor-pointer',
            TONE_BORDER[tpl.tone ?? 'default']
          )}
        >
          <span className="mt-0.5 shrink-0 text-accent">{tpl.icon ?? <Plus className="h-3.5 w-3.5" />}</span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-display text-[12px] font-bold text-ink">{tpl.label}</span>
            {tpl.description && <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{tpl.description}</span>}
          </span>
        </button>
      ))}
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
      <div ref={stageWrapRef} className="relative h-full w-full">
        <CanvasStage2D
          contentBounds={contentBounds}
          picker={picker}
          onOpenContextMenu={openCanvasMenu}
          onDragPreview={(ids, delta) => setDragDelta({ ids: new Set(ids), dx: delta.x, dy: delta.y })}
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
              {selectedEdgeId && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect(selectedEdgeId)
                    setSelectedEdgeId(null)
                  }}
                  className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-alert px-2.5 font-ui text-[11.5px] font-semibold text-alert hover:brightness-110 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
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
            onSelectEdge={(edgeId) => {
              setSelectedEdgeId(edgeId)
              if (edgeId) store.getState().setSelection([])
            }}
            hoveredTargetNodeId={hoveredTargetNodeId}
            wireDraft={wireDraft}
            onStartWire={startWireDrag}
            renderNodeBody={renderNodeBody}
          />
        </CanvasStage2D>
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
  onSelectEdge,
  hoveredTargetNodeId,
  wireDraft,
  onStartWire,
  renderNodeBody
}: {
  nodes: readonly GraphNodeItem<TData>[]
  edges: readonly GraphEdgeItem[]
  entryNodeId?: string
  nodeMap: Map<string, GraphNodeItem<TData>>
  offsetOf: (id: string) => Point2D
  selectedEdgeId: string | null
  onSelectEdge: (id: string | null) => void
  hoveredTargetNodeId: string | null
  wireDraft: WireDraft | null
  onStartWire: (e: React.PointerEvent, node: GraphNodeItem<TData>, portId: string, tone: GraphPortTone) => void
  renderNodeBody?: (node: GraphNodeItem<TData>) => ReactNode
}) {
  const selection = useCanvasEditor((s) => s.selection)
  const selectedSet = useMemo(() => new Set(selection), [selection])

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
      <svg
        className="pointer-events-none absolute left-0 top-0 overflow-visible"
        width={1}
        height={1}
      >
        {edges.map((edge) => {
          const fromNode = nodeMap.get(edge.fromNodeId)
          const toNode = nodeMap.get(edge.toNodeId)
          if (!fromNode || !toNode) return null
          const portSpec = fromNode.outputs.find((p) => p.id === edge.fromPort)
          const fromPt = outputPortPoint(fromNode, edge.fromPort, offsetOf(fromNode.id))
          const toPt = inputPortPoint(toNode, offsetOf(toNode.id))
          const d = bezierWirePath(fromPt, toPt)
          const isSelected = selectedEdgeId === edge.id
          const stroke = isSelected ? 'var(--color-accent)' : TONE_STROKE[portSpec?.tone ?? 'default']
          return (
            <g key={edge.id}>
              {/* Wide invisible hit stroke for easy clicking */}
              <path
                data-canvas-ui
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation()
                  onSelectEdge(isSelected ? null : edge.id)
                }}
              />
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={isSelected ? 3.2 : 2.2}
                strokeLinecap="round"
                opacity={isSelected ? 1 : 0.85}
              />
              <circle cx={toPt.x} cy={toPt.y} r={3.5} fill={stroke} />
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

      {/* Visual Node Cards Layer (outer wrapper is overflow-visible so sockets straddling the edge are NEVER clipped) */}
      {nodes.map((node) => {
        const off = offsetOf(node.id)
        const w = measureNodeWidth(node)
        const h = measureNodeHeight(node)
        const isSelected = selectedSet.has(node.id)
        const isDropTarget = hoveredTargetNodeId === node.id
        const isEntry = node.isEntry || node.id === entryNodeId

        return (
          <div
            key={node.id}
            style={{
              left: node.x + off.x,
              top: node.y + off.y,
              width: w,
              minHeight: h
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

              {/* Domain Body Preview */}
              <div
                style={{ height: NODE_BODY_BASE_HEIGHT }}
                className="shrink-0 overflow-hidden px-3 py-1.5 text-[11px] leading-snug text-dim"
              >
                {renderNodeBody ? renderNodeBody(node) : (node.subtitle || 'Configure in Inspector')}
              </div>

              {/* Typed Output Port Labels */}
              <div className="flex flex-col border-t border-line/25 py-1">
                {node.outputs.map((port) => (
                  <div
                    key={port.id}
                    style={{ height: NODE_PORT_ROW_HEIGHT }}
                    className="flex items-center justify-end pr-4 pl-3"
                  >
                    <span className="truncate font-ui text-[10.5px] font-medium text-ink/85">
                      {port.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Unclipped Input Port Socket (left edge of header, sibling outside .shell-slate) */}
            <div
              title="Drop wire here to connect"
              style={{ top: Math.round(NODE_HEADER_HEIGHT / 2) - 7 }}
              className={cn(
                'pointer-events-none absolute -left-[7px] z-20 h-3.5 w-3.5 rounded-full border-2 transition-transform',
                isDropTarget ? 'scale-125 border-ok bg-ok' : 'border-dim bg-bg'
              )}
            />

            {/* Unclipped Interactive Output Port Sockets (`data-canvas-ui` prevents CanvasStage2D capture from stealing wire drags!) */}
            {node.outputs.map((port, idx) => {
              const tone = port.tone ?? 'default'
              const centerY =
                NODE_HEADER_HEIGHT +
                NODE_BODY_BASE_HEIGHT +
                4 +
                idx * NODE_PORT_ROW_HEIGHT +
                Math.round(NODE_PORT_ROW_HEIGHT / 2)
              return (
                <button
                  key={port.id}
                  type="button"
                  data-canvas-ui
                  title={`Drag from "${port.label}" to connect to another node`}
                  style={{ top: centerY - 8 }}
                  onPointerDown={(e) => onStartWire(e, node, port.id, tone)}
                  className={cn(
                    'pointer-events-auto absolute -right-[8px] z-20 h-4 w-4 rounded-full border-2 shadow-sm transition-transform hover:scale-125 cursor-crosshair',
                    TONE_SOCKET[tone]
                  )}
                />
              )
            })}
          </div>
        )
      })}
    </>
  )
}
