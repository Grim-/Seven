import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, ChevronRight, Download, Layers, Play, Plus, Trash2, Upload } from 'lucide-react'
import {
  STORY_NODE_BY_KIND,
  storyNodeOutputPorts,
  storyNodesForContext,
  type Storyboard,
  type StoryEdge,
  type StoryNode,
  type StoryNodeContext,
  type StoryNodeKind
} from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useApp } from '../../store/app'
import { useAgents } from '../../store/agents'
import { useChatStoryboards } from '../../store/chatStoryboards'
import { toast } from '../../store/toasts'
import { usePlayMode } from '../play/state/playModeStore'
import {
  NodeGraphEditor,
  type GraphEdgeItem,
  type GraphNodeItem,
  type GraphNodeTemplate
} from '../nodeGraph'
import { openPortableExport, openPortableImportFromFiles } from '../portability/portabilityStore'
import { BrowsePick, Button, EmptyState, type MenuItem, confirmDelete } from '../ui'
import { isVisualDisplayNode } from './StoryNodeVisualPreview'
import { BoardSettingsTab } from './storyboardEditor/BoardSettingsTab'
import { CATEGORY_GROUP_LABEL, NODE_ICONS } from './storyboardEditor/icons'
import { NodeCardBody, NodeCardFooter } from './storyboardEditor/nodeCard'
import { NodeSettingsTab } from './storyboardEditor/NodeSettingsTab'
import { SelectionTab } from './storyboardEditor/SelectionTab'
import {
  buildDynamicOutputAddition,
  buildDynamicOutputRemoval,
  dynamicAddOutputLabel,
  isPortRemovable
} from './storyboardEditor/dynamicPorts'

/**
 * Context-Aware Visual Behavior-Tree / Storyboard Node Graph Editor.
 * - Filters the node catalog automatically by `context` (`'chat'`, `'world'`, or `'meta_event'`).
 * - Groups the palette cleanly into **Composites / Decorators / Conditions / Leafs**.
 * - Supports modern inline pin editing (`+ Add pin` / `−`), searchable right-click & wire-drop spawning,
 *   and first-class **Graphs-in-Graphs** (`sub_storyboard` drill-in, breadcrumbs, + New Sub-Graph, Collapse into Sub-Graph).
 */
export function StoryboardGraphEditor({
  worldId,
  initialBoardId = null,
  context: explicitContext,
  embeddedBoard = null,
  onChangeEmbeddedBoard,
  hideBoardBar = false
}: {
  worldId: string
  initialBoardId?: string | null
  context?: StoryNodeContext
  /** Optional controlled board for embedded contexts (`meta_event`, `trigger`) — edits call `onChangeEmbeddedBoard` instead of writing to storyboards store. */
  embeddedBoard?: Storyboard | null
  onChangeEmbeddedBoard?: (next: Storyboard) => void
  hideBoardBar?: boolean
}) {
  const isEmbedded = Boolean(embeddedBoard && onChangeEmbeddedBoard)
  const isStandalone = !worldId.trim()
  const context: StoryNodeContext = explicitContext ?? (isStandalone ? 'chat' : 'world')
  const agents = useAgents((s) => s.list)

  const boards =
    useLive<Storyboard[]>(
      () => engine('storyboards.list', { world: worldId }).catch(() => []),
      'storyboards.changed',
      [worldId]
    ) ?? []

  // Also load global standalone storyboards when in World or Embedded mode so reusable sub-graphs are always selectable & parameterizable!
  const globalBoards =
    useLive<Storyboard[]>(
      () => (isStandalone ? Promise.resolve([]) : engine('storyboards.list', { world: '' }).catch(() => [])),
      'storyboards.changed',
      [isStandalone]
    ) ?? []

  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(initialBoardId)
  const [breadcrumbs, setBreadcrumbs] = useState<string[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [inspectorTab, setInspectorTab] = useState<'node' | 'board'>('board')
  const [exposeOpen, setExposeOpen] = useState(false)
  const [inputsOpen, setInputsOpen] = useState(false)
  const [optimistic, setOptimistic] = useState<Record<string, Storyboard>>({})

  useEffect(() => {
    if (initialBoardId) {
      setSelectedBoardId(initialBoardId)
      setBreadcrumbs([])
      setSelectedNodeId(null)
      setSelectedNodeIds([])
      setInspectorTab('board')
    }
  }, [initialBoardId])

  useEffect(() => {
    if (selectedNodeIds.length > 0 || selectedNodeId) {
      setInspectorTab('node')
    } else if (!isEmbedded) {
      setInspectorTab('board')
    }
  }, [selectedNodeId, selectedNodeIds.length, isEmbedded])

  const boardById = useMemo(() => {
    const map = new Map<string, Storyboard>()
    for (const b of globalBoards) map.set(b.id, b)
    for (const b of boards) {
      const local = optimistic[b.id]
      map.set(b.id, local && local.updatedAt >= b.updatedAt ? local : b)
    }
    for (const [id, local] of Object.entries(optimistic)) {
      if (!map.has(id)) map.set(id, local)
    }
    return map
  }, [boards, globalBoards, optimistic])

  // Build grouped Templates strictly valid for this context (`chat` | `world` | `meta_event` | `trigger`)
  const activeTemplates = useMemo<GraphNodeTemplate[]>(() => {
    return storyNodesForContext(context).map((entry) => ({
      kind: entry.kind,
      group: CATEGORY_GROUP_LABEL[entry.category],
      label: entry.label,
      description: entry.description,
      tone: entry.tone,
      icon: NODE_ICONS[entry.kind]
    }))
  }, [context])

  const activeBoard = useMemo(() => {
    if (isEmbedded && embeddedBoard) return embeddedBoard
    if (selectedBoardId && boardById.has(selectedBoardId)) return boardById.get(selectedBoardId)!
    const first = boards[0]
    return first ? (boardById.get(first.id) ?? first) : null
  }, [isEmbedded, embeddedBoard, boards, selectedBoardId, boardById])

  useEffect(() => {
    if (!isEmbedded && activeBoard && activeBoard.id !== selectedBoardId) {
      setSelectedBoardId(activeBoard.id)
    }
  }, [isEmbedded, activeBoard, selectedBoardId])

  const persistBoard = (next: Storyboard) => {
    const stamped: Storyboard = { ...next, updatedAt: Date.now() }
    if (isEmbedded && onChangeEmbeddedBoard) {
      onChangeEmbeddedBoard(stamped)
      return
    }
    setOptimistic((prev) => ({ ...prev, [stamped.id]: stamped }))
    void engine('storyboards.save', { world: worldId, storyboard: stamped, previousId: stamped.id }).catch(
      failed('Could not save storyboard')
    )
  }

  const createNewBoard = async () => {
    try {
      const created = await engine('storyboards.createStarter', { world: worldId })
      setBreadcrumbs([])
      setSelectedBoardId(created.id)
      setSelectedNodeId(created.entryNodeId)
      toast.success('Storyboard Created', `Opened "${created.title}"`)
    } catch (err) {
      failed('Could not create storyboard')(err)
    }
  }

  /** Drill straight into a nested Sub-Graph while preserving parent breadcrumbs. */
  const openSubGraph = (targetBoardId: string) => {
    if (!activeBoard || !targetBoardId || targetBoardId === activeBoard.id) return
    if (!boardById.has(targetBoardId)) {
      toast.error('Sub-Graph Not Found', `No storyboard with ID "${targetBoardId}".`)
      return
    }
    setBreadcrumbs((prev) => [...prev, activeBoard.id])
    setSelectedBoardId(targetBoardId)
    setSelectedNodeId(null)
  }

  /** Create a fresh minimal Sub-Graph, wire it onto a `sub_storyboard` node, and drill right into it! */
  const createAndLinkSubGraph = async (node: StoryNode) => {
    if (!activeBoard) return
    const subId = `sub_${Date.now().toString(36)}`
    const title = node.title && node.title !== 'Sub-Graph' ? node.title : `Sub-Graph (${activeBoard.title})`
    const entryId = `narration_${Date.now().toString(36)}`
    const subBoard: Storyboard = {
      id: subId,
      worldId,
      title,
      description: `Sub-graph called from "${activeBoard.title}".`,
      trigger: { on: 'manual', once: false },
      entryNodeId: entryId,
      nodes: [
        {
          id: entryId,
          kind: 'narration',
          title: 'Sub-Graph Start',
          x: 120,
          y: 120,
          data: { text: '' }
        }
      ],
      edges: [],
      updatedAt: Date.now()
    }
    try {
      const saved = await engine('storyboards.save', { world: worldId, storyboard: subBoard, previousId: null })
      setOptimistic((prev) => ({ ...prev, [saved.id]: saved }))
      const nextNodes = activeBoard.nodes.map((n) =>
        n.id === node.id ? { ...n, title: saved.title, data: { ...n.data, storyboardId: saved.id } } : n
      )
      persistBoard({ ...activeBoard, nodes: nextNodes })
      setBreadcrumbs((prev) => [...prev, activeBoard.id])
      setSelectedBoardId(saved.id)
      setSelectedNodeId(saved.entryNodeId)
      toast.success('Sub-Graph Created', `Opened "${saved.title}"`)
    } catch (err) {
      failed('Could not create sub-graph')(err)
    }
  }

  /** Collapse 1+ selected nodes into a clean reusable Sub-Graph node, preserving incoming & outgoing wires! */
  const collapseSelectionIntoSubGraph = async (ids: readonly string[]) => {
    if (!activeBoard || !ids.length) return
    const selSet = new Set(ids)
    const pickedNodes = activeBoard.nodes.filter((n) => selSet.has(n.id))
    if (!pickedNodes.length) return

    // Compute centroid for the replacement Sub-Graph node and normalized coords for the extracted nodes
    const minX = Math.min(...pickedNodes.map((n) => n.x))
    const minY = Math.min(...pickedNodes.map((n) => n.y))
    const avgX = Math.round(pickedNodes.reduce((s, n) => s + n.x, 0) / pickedNodes.length)
    const avgY = Math.round(pickedNodes.reduce((s, n) => s + n.y, 0) / pickedNodes.length)

    const internalEdges = activeBoard.edges.filter((e) => selSet.has(e.fromNodeId) && selSet.has(e.toNodeId))
    const incomingEdges = activeBoard.edges.filter((e) => !selSet.has(e.fromNodeId) && selSet.has(e.toNodeId))
    const outgoingEdges = activeBoard.edges.filter((e) => selSet.has(e.fromNodeId) && !selSet.has(e.toNodeId))

    // Pick best entry node inside the collapsed set (parent entry, or first incoming target, or leftmost node)
    const entryInside =
      (selSet.has(activeBoard.entryNodeId) ? activeBoard.entryNodeId : null) ??
      incomingEdges[0]?.toNodeId ??
      pickedNodes.slice().sort((a, b) => a.x - b.x)[0].id

    const subId = `sub_${Date.now().toString(36)}`
    const subTitle = pickedNodes.length === 1 ? `Sub: ${pickedNodes[0].title}` : `Sub-Graph (${pickedNodes[0].title}…)`
    const subBoard: Storyboard = {
      id: subId,
      worldId,
      title: subTitle,
      description: `Collapsed from "${activeBoard.title}" (${pickedNodes.length} node${pickedNodes.length === 1 ? '' : 's'}).`,
      trigger: { on: 'manual', once: false },
      entryNodeId: entryInside,
      nodes: pickedNodes.map((n) => ({ ...n, x: Math.round(n.x - minX + 100), y: Math.round(n.y - minY + 100) })),
      edges: internalEdges,
      updatedAt: Date.now()
    }

    try {
      const saved = await engine('storyboards.save', { world: worldId, storyboard: subBoard, previousId: null })
      setOptimistic((prev) => ({ ...prev, [saved.id]: saved }))

      const subNodeId = `sub_storyboard_${Date.now().toString(36)}`
      const subNode: StoryNode = {
        id: subNodeId,
        kind: 'sub_storyboard',
        title: saved.title,
        x: avgX,
        y: avgY,
        data: { storyboardId: saved.id }
      }

      const remainingNodes = activeBoard.nodes.filter((n) => !selSet.has(n.id))
      const unaffectedEdges = activeBoard.edges.filter((e) => !selSet.has(e.fromNodeId) && !selSet.has(e.toNodeId))
      const rewiredIn: StoryEdge[] = incomingEdges.map((e) => ({ ...e, toNodeId: subNodeId }))
      const firstOut = outgoingEdges[0]
      const rewiredOut: StoryEdge[] = firstOut
        ? [{ id: `e_${Date.now().toString(36)}`, fromNodeId: subNodeId, fromPort: 'next', toNodeId: firstOut.toNodeId }]
        : []

      persistBoard({
        ...activeBoard,
        nodes: [...remainingNodes, subNode],
        edges: [...unaffectedEdges, ...rewiredIn, ...rewiredOut],
        entryNodeId: selSet.has(activeBoard.entryNodeId) ? subNodeId : activeBoard.entryNodeId
      })
      setSelectedNodeId(subNodeId)
      toast.success('Collapsed into Sub-Graph', `Created "${saved.title}" — double-click to edit inside`)
    } catch (err) {
      failed('Could not collapse nodes into sub-graph')(err)
    }
  }

  const updateNodeById = (
    nodeId: string,
    patch: Partial<StoryNode>,
    dataPatch?: Partial<StoryNode['data']>,
    prunePortId?: string
  ) => {
    if (!activeBoard) return
    const nextNodes = activeBoard.nodes.map((n) =>
      n.id === nodeId ? { ...n, ...patch, data: dataPatch ? { ...n.data, ...dataPatch } : n.data } : n
    )
    const nextEdges = prunePortId
      ? activeBoard.edges.filter((e) => !(e.fromNodeId === nodeId && e.fromPort === prunePortId))
      : activeBoard.edges
    persistBoard({ ...activeBoard, nodes: nextNodes, edges: nextEdges })
  }

  const handleAddDynamicOutput = (
    nodeId: string,
    spawnAndConnect?: { kind: string; at: { x: number; y: number } }
  ): string | void => {
    if (!activeBoard) return
    const sourceNode = activeBoard.nodes.find((n) => n.id === nodeId)
    if (!sourceNode) return
    const added = buildDynamicOutputAddition(sourceNode)
    if (!added) return

    let nextNodes = activeBoard.nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, ...added.dataPatch } } : n
    )
    let nextEdges = activeBoard.edges

    if (spawnAndConnect) {
      const k = spawnAndConnect.kind as StoryNodeKind
      const meta = STORY_NODE_BY_KIND[k]
      const newId = `${k}_${Date.now().toString(36)}`
      const spawned: StoryNode = {
        id: newId,
        kind: k,
        title: meta?.label ?? 'Beat',
        x: spawnAndConnect.at.x,
        y: spawnAndConnect.at.y,
        data: meta ? meta.defaultData() : {}
      }
      nextNodes = [...nextNodes, spawned]
      nextEdges = [
        ...nextEdges,
        {
          id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          fromNodeId: nodeId,
          fromPort: added.newPortId,
          toNodeId: newId
        }
      ]
      persistBoard({ ...activeBoard, nodes: nextNodes, edges: nextEdges })
      setSelectedNodeId(newId)
      setSelectedNodeIds([newId])
      return newId
    }

    persistBoard({ ...activeBoard, nodes: nextNodes, edges: nextEdges })
    return added.newPortId
  }

  const handleConnectNewDynamicOutput = (fromNodeId: string, toNodeId: string) => {
    if (!activeBoard || fromNodeId === toNodeId) return
    const sourceNode = activeBoard.nodes.find((n) => n.id === fromNodeId)
    if (!sourceNode) return
    const added = buildDynamicOutputAddition(sourceNode)
    if (!added) return

    const nextNodes = activeBoard.nodes.map((n) =>
      n.id === fromNodeId ? { ...n, data: { ...n.data, ...added.dataPatch } } : n
    )
    const nextEdge: StoryEdge = {
      id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      fromNodeId,
      fromPort: added.newPortId,
      toNodeId
    }
    persistBoard({ ...activeBoard, nodes: nextNodes, edges: [...activeBoard.edges, nextEdge] })
  }

  const handleRemoveDynamicOutput = (nodeId: string, portId: string) => {
    if (!activeBoard) return
    const sourceNode = activeBoard.nodes.find((n) => n.id === nodeId)
    if (!sourceNode) return
    const removed = buildDynamicOutputRemoval(sourceNode, portId)
    if (!removed) return

    const prunedSet = new Set(removed.prunedPorts)
    const nextNodes = activeBoard.nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, ...removed.dataPatch } } : n
    )
    const nextEdges = activeBoard.edges.filter(
      (e) => !(e.fromNodeId === nodeId && prunedSet.has(e.fromPort))
    )
    persistBoard({ ...activeBoard, nodes: nextNodes, edges: nextEdges })
  }

  const duplicateNode = (node: StoryNode) => {
    if (!activeBoard) return
    const copyId = `${node.kind}_${Date.now().toString(36)}`
    const copy: StoryNode = {
      ...node,
      id: copyId,
      title: `${node.title} (Copy)`,
      x: Math.round(node.x + 36),
      y: Math.round(node.y + 36),
      data: JSON.parse(JSON.stringify(node.data)) as StoryNode['data']
    }
    persistBoard({ ...activeBoard, nodes: [...activeBoard.nodes, copy] })
    setSelectedNodeId(copyId)
    setSelectedNodeIds([copyId])
  }

  const alignSelectedNodes = (axis: 'left' | 'top') => {
    if (!activeBoard || selectedNodeIds.length < 2) return
    const selSet = new Set(selectedNodeIds)
    const picked = activeBoard.nodes.filter((n) => selSet.has(n.id))
    if (picked.length < 2) return
    const targetVal =
      axis === 'left'
        ? Math.min(...picked.map((n) => n.x))
        : Math.min(...picked.map((n) => n.y))
    const nextNodes = activeBoard.nodes.map((n) =>
      selSet.has(n.id) ? (axis === 'left' ? { ...n, x: targetVal } : { ...n, y: targetVal }) : n
    )
    persistBoard({ ...activeBoard, nodes: nextNodes })
  }

  const testPlayBoard = () => {
    if (!activeBoard) return
    if (isStandalone) {
      useChatStoryboards.getState().launch(activeBoard.id)
      useApp.getState().setView('chat')
      return
    }
    usePlayMode.getState().enterStoryboard(activeBoard.id)
    useApp.getState().setView('play')
  }

  const graphNodes = useMemo<GraphNodeItem<StoryNode>[]>(() => {
    if (!activeBoard) return []
    return activeBoard.nodes.map((node) => {
      const meta = STORY_NODE_BY_KIND[node.kind]
      const isPinComposite = node.kind === 'sequence' || node.kind === 'selector' || node.kind === 'parallel'
      const isRichStage =
        node.kind === 'story_scroll' ||
        node.kind === 'scene_line' ||
        node.kind === 'narration' ||
        node.kind === 'title_card' ||
        node.kind === 'curtain'
      const isVisual = isVisualDisplayNode(node.kind)
      const hasFooter = node.kind === 'sub_storyboard'
      return {
        id: node.id,
        title: node.title,
        badge: node.exposedFields?.length ? `${meta.badge} · ${node.exposedFields.length} EXP` : meta.badge,
        accentTone: meta.tone,
        x: node.x,
        y: node.y,
        bodyHeight: isPinComposite ? 0 : isRichStage ? 112 : isVisual ? 82 : undefined,
        bodyFlush: isVisual,
        footerHeight: hasFooter ? 30 : 0,
        addOutputLabel: dynamicAddOutputLabel(node),
        isEntry: activeBoard.entryNodeId === node.id,
        outputs: storyNodeOutputPorts(node).map((p) => ({
          ...p,
          removable: isPortRemovable(node, p.id)
        })),
        data: node
      }
    })
  }, [activeBoard])

  const graphEdges = useMemo<GraphEdgeItem[]>(() => {
    if (!activeBoard) return []
    return activeBoard.edges.map((e) => ({
      id: e.id,
      fromNodeId: e.fromNodeId,
      fromPort: e.fromPort,
      toNodeId: e.toNodeId,
      label: e.label
    }))
  }, [activeBoard])

  const selectedNode = useMemo(
    () => activeBoard?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [activeBoard, selectedNodeId]
  )

  const selectedMultiNodes = useMemo(() => {
    if (!activeBoard || selectedNodeIds.length < 2) return []
    const set = new Set(selectedNodeIds)
    return activeBoard.nodes.filter((n) => set.has(n.id))
  }, [activeBoard, selectedNodeIds])

  const updateSelectedNode = (patch: Partial<StoryNode>, dataPatch?: Partial<StoryNode['data']>) => {
    if (!selectedNode) return
    updateNodeById(selectedNode.id, patch, dataPatch)
  }

  const boardRef = (board: Storyboard): string => (board.worldId ? `${board.worldId}/${board.id}` : board.id)

  if (!activeBoard) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-8">
        <EmptyState title="No storyboards yet">
          Build visual Behavior-Tree &amp; Storyboard node graphs with Composites, Decorators, Conditions, and interactive Leafs.
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNewBoard()}>
              Create Starter Storyboard
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => void openPortableImportFromFiles('storyboard')}
            >
              Import
            </Button>
          </div>
        </EmptyState>
      </div>
    )
  }

  const allBoardOptions = [...boardById.values()].map((b) => ({ value: b.id, label: b.title, group: 'Storyboards' }))
  const selectedMeta = selectedNode ? STORY_NODE_BY_KIND[selectedNode.kind] : null
  const activeInspectorTab: 'node' | 'board' = isEmbedded ? 'node' : inspectorTab
  const selectedNodeWires = selectedNode
    ? activeBoard.edges.filter((e) => e.fromNodeId === selectedNode.id || e.toNodeId === selectedNode.id)
    : []

  const inspectorPanel = (
    <div className="flex h-full min-h-0 flex-col font-ui text-[12px]">
      {/* CLEAN 2-TAB INSPECTOR SWITCHER (Node vs. Board — never wastes half the drawer with Board settings above a Node!) */}
      {!isEmbedded && (
        <div className="flex h-8 shrink-0 items-center border-b border-line/45 tone-well-50 px-1.5">
          <button
            type="button"
            onClick={() => setInspectorTab('node')}
            className={`flex h-full flex-1 items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeInspectorTab === 'node'
                ? 'text-accent shadow-[inset_0_-2px_0_var(--color-accent)]'
                : 'text-dim hover:text-ink'
            }`}
          >
            <span>
              {selectedMultiNodes.length > 1
                ? `Selection (${selectedMultiNodes.length})`
                : selectedNode
                  ? 'Node'
                  : 'Node'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('board')}
            className={`flex h-full flex-1 items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeInspectorTab === 'board'
                ? 'text-accent shadow-[inset_0_-2px_0_var(--color-accent)]'
                : 'text-dim hover:text-ink'
            }`}
          >
            <span>Board</span>
            {(activeBoard.inputs?.length ?? 0) > 0 && (
              <span className="font-data text-[9.5px] text-tint-cyan">{activeBoard.inputs!.length}</span>
            )}
          </button>
        </div>
      )}

      {/* SCROLLABLE INSPECTOR BODY */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">

        {activeInspectorTab === 'board' && !isEmbedded && (
          <BoardSettingsTab
            activeBoard={activeBoard}
            isStandalone={isStandalone}
            inputsOpen={inputsOpen}
            setInputsOpen={setInputsOpen}
            persistBoard={persistBoard}
          />
        )}

        {activeInspectorTab === 'node' && selectedMultiNodes.length > 1 && (
          <SelectionTab
            activeBoard={activeBoard}
            selectedMultiNodes={selectedMultiNodes}
            selectedNodeIds={selectedNodeIds}
            persistBoard={persistBoard}
            setSelectedNodeId={setSelectedNodeId}
            setSelectedNodeIds={setSelectedNodeIds}
            alignSelectedNodes={alignSelectedNodes}
            collapseSelectionIntoSubGraph={collapseSelectionIntoSubGraph}
          />
        )}

        {activeInspectorTab === 'node' && selectedMultiNodes.length <= 1 && (
          <NodeSettingsTab
            worldId={worldId}
            activeBoard={activeBoard}
            selectedNode={selectedNode}
            selectedMeta={selectedMeta}
            selectedNodeWires={selectedNodeWires}
            exposeOpen={exposeOpen}
            setExposeOpen={setExposeOpen}
            allBoardOptions={allBoardOptions}
            boardById={boardById}
            persistBoard={persistBoard}
            updateSelectedNode={updateSelectedNode}
            duplicateNode={duplicateNode}
            openSubGraph={openSubGraph}
            createAndLinkSubGraph={createAndLinkSubGraph}
            setSelectedNodeId={setSelectedNodeId}
            setSelectedNodeIds={setSelectedNodeIds}
          />
        )}

      </div>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      {/* Top Storyboard Bar */}
      {!hideBoardBar && !isEmbedded && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/50 tone-sidebar-80 px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-60">
              <BrowsePick
                value={activeBoard.id}
                options={allBoardOptions}
                placeholder="Select storyboard"
                clearable={false}
                onChange={(val) => {
                  if (val) {
                    setBreadcrumbs([])
                    setSelectedBoardId(val)
                    setSelectedNodeId(null)
                  }
                }}
              />
            </div>
            <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNewBoard()}>
              New
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="w-7 px-0"
              title="Import storyboards"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => void openPortableImportFromFiles('storyboard')}
            />
            <Button
              size="sm"
              variant="ghost"
              className="w-7 px-0"
              title={`Export "${activeBoard.title}"`}
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() =>
                openPortableExport({
                  items: [{ kind: 'storyboard', id: boardRef(activeBoard), title: activeBoard.title }]
                })
              }
            />
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 className="h-3.5 w-3.5 text-alert" />}
              onClick={() =>
                confirmDelete(`Delete "${activeBoard.title}"?`, 'This storyboard graph will be removed.', async () => {
                  await engine('storyboards.delete', { world: worldId, id: activeBoard.id })
                  setBreadcrumbs([])
                  setSelectedBoardId(null)
                  setSelectedNodeId(null)
                })
              }
            >
              Delete
            </Button>
          </div>

          <Button size="sm" variant="primary" icon={<Play className="h-3.5 w-3.5" />} onClick={testPlayBoard}>
            {isStandalone ? 'Run in Chat' : 'Test in Play View'}
          </Button>
        </div>
      )}

      {/* Sub-Graph Breadcrumb Navigation Bar (Graphs-in-Graphs!) */}
      {breadcrumbs.length > 0 && (
        <div className="flex items-center gap-1 border-b border-line/40 tone-well-50 px-3 py-1 text-[11px]">
          <Layers className="mr-1 h-3.5 w-3.5 shrink-0 text-tint-cyan" />
          {breadcrumbs.map((crumbId, idx) => {
            const b = boardById.get(crumbId)
            return (
              <span key={`${crumbId}-${idx}`} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBoardId(crumbId)
                    setBreadcrumbs(breadcrumbs.slice(0, idx))
                    setSelectedNodeId(null)
                  }}
                  className="font-ui font-semibold text-dim hover:text-accent hover:underline cursor-pointer"
                >
                  {b?.title ?? crumbId}
                </button>
                <ChevronRight className="h-3 w-3 text-faint" />
              </span>
            )
          })}
          <span className="font-display font-bold text-ink">{activeBoard.title}</span>
        </div>
      )}

      {/* Reusable Visual Node Graph Editor */}
      <div className="min-h-0 flex-1">
        <NodeGraphEditor<StoryNode>
          editorId={`storyboard.${worldId || 'standalone'}`}
          nodes={graphNodes}
          edges={graphEdges}
          entryNodeId={activeBoard.entryNodeId}
          templates={activeTemplates}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onSelectNodes={(ids) => setSelectedNodeIds([...ids])}
          onMoveNodes={(positions) => {
            const nextNodes = activeBoard.nodes.map((n) =>
              positions[n.id] ? { ...n, x: positions[n.id].x, y: positions[n.id].y } : n
            )
            persistBoard({ ...activeBoard, nodes: nextNodes })
          }}
          onConnect={(fromNodeId, fromPort, toNodeId) => {
            const filtered = activeBoard.edges.filter((e) => !(e.fromNodeId === fromNodeId && e.fromPort === fromPort))
            const nextEdge = {
              id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              fromNodeId,
              fromPort,
              toNodeId
            }
            persistBoard({ ...activeBoard, edges: [...filtered, nextEdge] })
          }}
          onDisconnect={(edgeId) => {
            persistBoard({ ...activeBoard, edges: activeBoard.edges.filter((e) => e.id !== edgeId) })
          }}
          onAddNode={(kind, at, autoConnectFrom) => {
            const k = kind as StoryNodeKind
            const meta = STORY_NODE_BY_KIND[k]
            const id = `${k}_${Date.now().toString(36)}`
            const node: StoryNode = {
              id,
              kind: k,
              title: meta?.label ?? 'Beat',
              x: at.x,
              y: at.y,
              data: meta ? meta.defaultData() : {}
            }
            let nextEdges = activeBoard.edges
            if (autoConnectFrom) {
              nextEdges = [
                ...activeBoard.edges.filter(
                  (e) => !(e.fromNodeId === autoConnectFrom.fromNodeId && e.fromPort === autoConnectFrom.fromPort)
                ),
                {
                  id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  fromNodeId: autoConnectFrom.fromNodeId,
                  fromPort: autoConnectFrom.fromPort,
                  toNodeId: id
                }
              ]
            }
            persistBoard({
              ...activeBoard,
              nodes: [...activeBoard.nodes, node],
              edges: nextEdges,
              entryNodeId: activeBoard.entryNodeId || id
            })
            setSelectedNodeId(id)
            setSelectedNodeIds([id])
          }}
          onAddDynamicOutput={handleAddDynamicOutput}
          onConnectNewDynamicOutput={handleConnectNewDynamicOutput}
          onRemoveDynamicOutput={handleRemoveDynamicOutput}
          onDeleteNodes={(ids) => {
            const gone = new Set(ids)
            const nextNodes = activeBoard.nodes.filter((n) => !gone.has(n.id))
            const nextEdges = activeBoard.edges.filter((e) => !gone.has(e.fromNodeId) && !gone.has(e.toNodeId))
            persistBoard({
              ...activeBoard,
              nodes: nextNodes,
              edges: nextEdges,
              entryNodeId: gone.has(activeBoard.entryNodeId) ? (nextNodes[0]?.id ?? '') : activeBoard.entryNodeId
            })
            if (selectedNodeId && gone.has(selectedNodeId)) setSelectedNodeId(null)
            setSelectedNodeIds((prev) => prev.filter((id) => !gone.has(id)))
          }}
          onNodeDoubleClick={(item) => {
            const n = item.data
            if (n.kind === 'sub_storyboard') {
              if (n.data.storyboardId && boardById.has(n.data.storyboardId)) {
                openSubGraph(n.data.storyboardId)
              } else {
                void createAndLinkSubGraph(n)
              }
            }
          }}
          extraNodeMenuItems={(item, selection): MenuItem[] => {
            const n = item.data
            const out: MenuItem[] = []
            if (n.kind === 'sub_storyboard') {
              if (n.data.storyboardId && boardById.has(n.data.storyboardId)) {
                out.push({
                  label: 'Open Sub-Graph ↗',
                  icon: <ArrowUpRight className="h-3.5 w-3.5 text-tint-cyan" />,
                  onSelect: () => openSubGraph(n.data.storyboardId!)
                })
              } else {
                out.push({
                  label: 'Create & Open Sub-Graph',
                  icon: <Plus className="h-3.5 w-3.5 text-tint-cyan" />,
                  onSelect: () => void createAndLinkSubGraph(n)
                })
              }
            }
            out.push({
              label:
                selection.length > 1
                  ? `Collapse ${selection.length} nodes into Sub-Graph`
                  : 'Collapse into Sub-Graph',
              icon: <Layers className="h-3.5 w-3.5 text-tint-cyan" />,
              onSelect: () => void collapseSelectionIntoSubGraph(selection)
            })
            return out
          }}

          renderNodeBody={(item) => (
            <NodeCardBody
              node={item.data}
              activeBoard={activeBoard}
              boardById={boardById}
              agents={agents}
              updateNodeById={updateNodeById}
            />
          )}
          renderNodeFooter={(item) => (
            <NodeCardFooter
              node={item.data}
              boardById={boardById}
              openSubGraph={openSubGraph}
              createAndLinkSubGraph={createAndLinkSubGraph}
            />
          )}

          leftTitle="Node Library"
          rightTitle="Node Inspector"
          rightPanel={inspectorPanel}
        />
      </div>
    </div>
  )
}
