import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  Layers,
  Play,
  Plus,
  Settings2,
  SkipForward,
  SlidersHorizontal,
  Upload
} from 'lucide-react'
import { boardNodeRegistry } from '@shared/extensions/nodes/registry'
import {
  isLogicBoard,
  isStageNode,
  listStoryNodeCatalog,
  resolveStoryNodeMeta,
  storyboardEntryNodeId,
  storyNodeOutputPorts,
  type Storyboard,
  type StoryEdge,
  type StoryNode,
  type StoryNodeKind
} from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { useCommandHistory } from '../../lib/commandHistory'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { useExtensions } from '../../lib/useExtensions'
import { useLive } from '../../lib/useLive'
import { useApp } from '../../store/app'
import { useAgents } from '../../store/agents'
import { useChatStoryboards } from '../../store/chatStoryboards'
import { toast } from '../../store/toasts'
import { openArtMenu } from '../play/stageVisuals'
import { boardToneStyle } from '../boards/BoardBadge'
import { usePlayMode } from '../play/state/playModeStore'
import {
  COLLAPSED_KEY,
  SETTINGS_OPEN_KEY,
  SETTINGS_TAB_KEY
} from '@shared/graphTypes'
import {
  GraphCanvasSlate,
  measureNodeHeight,
  NodeGraphEditor,
  useGraphClipboardProps,
  type GraphEdgeItem,
  type GraphNodeItem,
  type GraphNodeTemplate
} from '../nodeGraph'
import { buildParamSettingSpecs } from '../nodeGraph/paramPortRows'
import { bySection, settingTabs } from '../nodeGraph/settingTabs'
import { openPortableExport, openPortableImportFromFiles } from '../portability/portabilityStore'
import { LogicBoardEditor } from '../boards/LogicBoardEditor'
import { useReportActiveEntry } from '../../store/activeKindEntry'
import { Button, EmptyState, NamedIcon, type MenuItem, confirmDelete } from '../ui'
import { StudioHeader } from '../studio/StudioHeader'
import { formatStoryRecipe } from '@shared/graphTypes/storyRecipeDsl'
import { saveBoardCopy } from './boardCopy'
import { tagSuggestions } from '../studio/tagCounts'
import { isVisualDisplayNode } from './StoryNodeVisualPreview'
import { BoardSettingsTab } from './storyboardEditor/BoardSettingsTab'
import { CopyPropertiesModal } from './storyboardEditor/CopyPropertiesModal'
import { openCreateStoryboardModal } from './storyboardEditor/CreateStoryboardModal'
import { StoryboardSwitcher } from './storyboardEditor/StoryboardSwitcher'
import {
  BoardMutationCommand,
  createAddNodeCommand,
  createConnectEdgeCommand,
  createDeleteNodesCommand,
  createDisconnectEdgeCommand,
  createMoveNodesCommand,
  createPasteNodesCommand,
  createPatchNodeCommand,
  createReorderPortEdgesCommand
} from './storyboardEditor/commands'
import { WorldScopeProvider } from '../game/worldScope'
import { nodeIcon } from './storyboardEditor/icons'
import { getNodeCard, type NodeCardFooterProps } from './inspector/cardRegistry'
import { NodeCardBody, NodeCardFooter } from './storyboardEditor/nodeCard'
import { NodeScenePreview } from './storyboardEditor/NodeScenePreview'
import { NodeSettingsTab } from './storyboardEditor/NodeSettingsTab'
import { SelectionTab } from './storyboardEditor/SelectionTab'
import { NODE_SECTION_LABELS, useStageClipboard } from './storyboardEditor/stageClipboard'
import {
  buildDynamicOutputAddition,
  buildDynamicOutputRemoval,
  dynamicAddOutputLabel,
  isPortRemovable
} from './storyboardEditor/dynamicPorts'

const EMPTY_BOARDS: Storyboard[] = []

/**
 * Context-Aware Visual Behavior-Tree / Storyboard Node Graph Editor.
 * - Groups the palette cleanly into **Composites / Decorators / Conditions / Leafs**.
 * - Supports modern inline pin editing (`+ Add pin` / `−`), searchable right-click & wire-drop spawning,
 *   and first-class **Graphs-in-Graphs** (`sub_storyboard` drill-in, breadcrumbs, + New Sub-Graph, Collapse into Sub-Graph).
 */
export function StoryboardGraphEditor(props: StoryboardGraphEditorProps) {
  return (
    <WorldScopeProvider worldId={props.worldId.trim() || null}>
      <ScopedGraphEditor {...props} />
    </WorldScopeProvider>
  )
}

interface StoryboardGraphEditorProps {
  worldId: string
  initialBoardId?: string | null
  initialNodeId?: string | null
  /** Optional controlled board for an embedded editor — edits call `onChangeEmbeddedBoard` instead of writing to the storyboards store. */
  embeddedBoard?: Storyboard | null
  onChangeEmbeddedBoard?: (next: Storyboard) => void
  hideBoardBar?: boolean
  onBack?: () => void
}

function ScopedGraphEditor({
  worldId,
  initialBoardId = null,
  initialNodeId = null,
  embeddedBoard = null,
  onChangeEmbeddedBoard,
  hideBoardBar = false,
  onBack
}: StoryboardGraphEditorProps) {
  const isEmbedded = Boolean(embeddedBoard && onChangeEmbeddedBoard)
  const isStandalone = !worldId.trim()
  const agents = useAgents((s) => s.list)

  const boards =
    useLive<Storyboard[]>(
      () => engine('storyboards.list', { world: worldId }),
      'storyboards.changed',
      [worldId]
    ) ?? EMPTY_BOARDS

  // Also load global standalone storyboards when in World or Embedded mode so reusable sub-graphs are always selectable & parameterizable!
  const globalBoards =
    useLive<Storyboard[]>(
      () => (isStandalone ? Promise.resolve(EMPTY_BOARDS) : engine('storyboards.list', { world: '' })),
      'storyboards.changed',
      [isStandalone]
    ) ?? EMPTY_BOARDS

  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(initialBoardId)
  const [breadcrumbs, setBreadcrumbs] = useState<string[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() =>
    initialNodeId ?? (isEmbedded && embeddedBoard ? (embeddedBoard.entryNodeId || embeddedBoard.nodes[0]?.id || null) : null)
  )
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [nodeSlateOpen, setNodeSlateOpen] = useState<boolean>(() =>
    Boolean(initialNodeId || (isEmbedded && embeddedBoard && embeddedBoard.nodes.length === 1))
  )
  const [boardSlateOpen, setBoardSlateOpen] = useState(false)
  const [directorNodeId, setDirectorNodeId] = useState<string | null>(null)
  const [copyPropsNode, setCopyPropsNode] = useState<StoryNode | null>(null)
  const [previewNodeIds, setPreviewNodeIds] = useState<Record<string, boolean>>({})
  const toggleNodePreview = (id: string) =>
    setPreviewNodeIds((prev) => ({ ...prev, [id]: !prev[id] }))

  useEffect(() => {
    if (!initialNodeId) return
    setSelectedNodeId(initialNodeId)
    setSelectedNodeIds([initialNodeId])
    setNodeSlateOpen(true)
  }, [initialNodeId])
  const [exposeOpen, setExposeOpen] = useState(false)
  const [inputsOpen, setInputsOpen] = useState(false)
  const [optimistic, setOptimistic] = useState<Record<string, Storyboard>>({})
  const liveViewportsRef = useRef<Map<string, { x: number; y: number; zoom: number }>>(new Map())

  useEffect(() => {
    if (initialBoardId) {
      setSelectedBoardId(initialBoardId)
      setBreadcrumbs([])
      setSelectedNodeId(null)
      setSelectedNodeIds([])
      setNodeSlateOpen(false)
    }
  }, [initialBoardId])

  const boardById = useMemo(() => {
    const map = new Map<string, Storyboard>()
    for (const b of globalBoards) {
      const local = optimistic[b.id]
      map.set(b.id, local && local.updatedAt >= b.updatedAt ? local : b)
    }
    for (const b of boards) {
      const local = optimistic[b.id]
      map.set(b.id, local && local.updatedAt >= b.updatedAt ? local : b)
    }
    for (const [id, local] of Object.entries(optimistic)) {
      if (!map.has(id)) map.set(id, local)
    }
    return map
  }, [boards, globalBoards, optimistic])
  const boardTagSuggestions = useMemo(() => tagSuggestions([...boardById.values()]), [boardById])

  const activeBoard = useMemo(() => {
    if (isEmbedded && embeddedBoard) return embeddedBoard
    if (selectedBoardId && boardById.has(selectedBoardId)) return boardById.get(selectedBoardId)!
    const first = boards[0]
    return first ? (boardById.get(first.id) ?? first) : null
  }, [isEmbedded, embeddedBoard, boards, selectedBoardId, boardById])

  useReportActiveEntry('storyboard', !worldId && !isEmbedded && activeBoard ? activeBoard.id : null, activeBoard?.title ?? null)

  // Build plain-English 2-level grouped Templates for the whole palette (built-in + registered Module/extension nodes)
  const registeredGraphNodes = useExtensions(boardNodeRegistry, (d) => d.graphScope === 'storyboard')
  const activeTemplates = useMemo<GraphNodeTemplate[]>(() => {
    const extById = new Map(registeredGraphNodes.map((d) => [d.id, d]))
    return listStoryNodeCatalog().map((entry) => {
      const ext = extById.get(entry.kind)
      return {
        kind: entry.kind,
        group: entry.menuGroup,
        subgroup: entry.menuSubgroup,
        label: entry.label,
        description: entry.description,
        tone: entry.tone,
        icon: nodeIcon(entry.kind) ?? (ext?.icon ? <NamedIcon name={ext.icon} className="h-3.5 w-3.5" /> : undefined)
      }
    })
  }, [registeredGraphNodes])

  // Keep newly selected/created boards hydrated immediately so `selectedBoardId` is never clobbered while `storyboards.list` refreshes.
  useEffect(() => {
    if (isEmbedded || !selectedBoardId || boardById.has(selectedBoardId)) return
    let cancelled = false
    void (async () => {
      const fetched =
        (await engine('storyboards.get', { world: worldId, id: selectedBoardId })) ??
        (worldId ? await engine('storyboards.get', { world: '', id: selectedBoardId }) : null)
      if (!cancelled && fetched) {
        setOptimistic((prev) => ({ ...prev, [fetched.id]: fetched }))
      }
    })().catch(noteFailure('storyboards', 'Could not load the storyboard'))
    return () => {
      cancelled = true
    }
  }, [isEmbedded, selectedBoardId, boardById, worldId])

  useEffect(() => {
    if (!isEmbedded && !selectedBoardId && activeBoard) {
      setSelectedBoardId(activeBoard.id)
    }
  }, [isEmbedded, activeBoard, selectedBoardId])

  const cmdHistory = useCommandHistory(activeBoard?.id ?? 'none')

  const latestBoardRef = useRef<Storyboard | null>(activeBoard)
  if (
    !activeBoard ||
    !latestBoardRef.current ||
    latestBoardRef.current.id !== activeBoard.id ||
    activeBoard.updatedAt >= latestBoardRef.current.updatedAt
  ) {
    latestBoardRef.current = activeBoard
  }

  const currentBoard = (): Storyboard | null => latestBoardRef.current ?? activeBoard

  const resolveBoardWorld = (board: Storyboard): string =>
    board.worldId !== undefined ? board.worldId : (isStandalone ? '' : worldId)

  const applyBoard = (next: Storyboard) => {
    const prevStamp = latestBoardRef.current?.id === next.id ? latestBoardRef.current.updatedAt : 0
    // The entry is always the board's root, so it follows the wiring instead of a manual setting.
    const stamped: Storyboard = {
      ...next,
      entryNodeId: storyboardEntryNodeId(next),
      updatedAt: Math.max(Date.now(), prevStamp + 1)
    }
    latestBoardRef.current = stamped
    if (isEmbedded && onChangeEmbeddedBoard) {
      onChangeEmbeddedBoard(stamped)
      return
    }
    const saveWorld = resolveBoardWorld(stamped)
    setOptimistic((prev) => ({ ...prev, [stamped.id]: stamped }))
    void engine('storyboards.save', { world: saveWorld, storyboard: stamped, previousId: stamped.id })
      .then((saved) => {
        setOptimistic((prev) => {
          const cur = prev[saved.id]
          if (cur && cur.updatedAt > saved.updatedAt) return prev
          return { ...prev, [saved.id]: saved }
        })
      })
      .catch(failed('Could not save storyboard'))
  }

  const applyBoardRef = useRef(applyBoard)
  applyBoardRef.current = applyBoard
  const runApplyBoard = (next: Storyboard) => applyBoardRef.current(next)

  const persistBoard = (next: Storyboard, label = 'Edit storyboard', mergeKey?: string) => {
    const cur = currentBoard()
    if (!cur) {
      runApplyBoard(next)
      return
    }
    cmdHistory.execute(new BoardMutationCommand(label, cur, next, runApplyBoard, mergeKey))
  }

  const switchToCreatedBoard = (created: Storyboard) => {
    setOptimistic((prev) => ({ ...prev, [created.id]: created }))
    setBreadcrumbs([])
    setSelectedBoardId(created.id)
    setSelectedNodeId(created.entryNodeId || created.nodes[0]?.id || null)
    setSelectedNodeIds([])
    setNodeSlateOpen(false)
  }

  const promptCreateNewBoard = () => {
    openCreateStoryboardModal({
      worldId,
      onCreated: switchToCreatedBoard
    })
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
    const entryId = `scene_${Date.now().toString(36)}`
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
          kind: 'scene_line',
          title: 'Sub-Graph Start',
          x: 120,
          y: 120,
          data: { text: '', lines: [{ id: 'l_1', text: '' }] }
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

    const minX = Math.min(...pickedNodes.map((n) => n.x))
    const minY = Math.min(...pickedNodes.map((n) => n.y))
    const avgX = Math.round(pickedNodes.reduce((s, n) => s + n.x, 0) / pickedNodes.length)
    const avgY = Math.round(pickedNodes.reduce((s, n) => s + n.y, 0) / pickedNodes.length)

    const internalEdges = activeBoard.edges.filter((e) => selSet.has(e.fromNodeId) && selSet.has(e.toNodeId))
    const incomingEdges = activeBoard.edges.filter((e) => !selSet.has(e.fromNodeId) && selSet.has(e.toNodeId))
    const outgoingEdges = activeBoard.edges.filter((e) => selSet.has(e.fromNodeId) && !selSet.has(e.toNodeId))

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
    prunePortId?: string,
    meta?: { label?: string; mergeKey?: string }
  ) => {
    const cur = currentBoard()
    if (!cur) return
    cmdHistory.execute(
      createPatchNodeCommand(cur, nodeId, patch, dataPatch, prunePortId, runApplyBoard, meta)
    )
  }

  const handleAddDynamicOutput = (
    nodeId: string,
    spawnAndConnect?: { kind: string; at: { x: number; y: number } }
  ): string | void => {
    const cur = currentBoard()
    if (!cur) return
    const sourceNode = cur.nodes.find((n) => n.id === nodeId)
    if (!sourceNode) return
    const added = buildDynamicOutputAddition(sourceNode)
    if (!added) return

    let nextNodes = cur.nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, ...added.dataPatch } } : n
    )
    let nextEdges = cur.edges

    if (spawnAndConnect) {
      const k = spawnAndConnect.kind as StoryNodeKind
      const meta = resolveStoryNodeMeta(k)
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
      persistBoard({ ...cur, nodes: nextNodes, edges: nextEdges })
      setSelectedNodeId(newId)
      setSelectedNodeIds([newId])
      setNodeSlateOpen(true)
      return newId
    }

    persistBoard({ ...cur, nodes: nextNodes, edges: nextEdges })
    return added.newPortId
  }

  const handleConnectNewDynamicOutput = (fromNodeId: string, toNodeId: string) => {
    const cur = currentBoard()
    if (!cur || fromNodeId === toNodeId) return
    const sourceNode = cur.nodes.find((n) => n.id === fromNodeId)
    if (!sourceNode) return
    const added = buildDynamicOutputAddition(sourceNode)
    if (!added) return

    const nextNodes = cur.nodes.map((n) =>
      n.id === fromNodeId ? { ...n, data: { ...n.data, ...added.dataPatch } } : n
    )
    const nextEdge: StoryEdge = {
      id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      fromNodeId,
      fromPort: added.newPortId,
      toNodeId
    }
    persistBoard({ ...cur, nodes: nextNodes, edges: [...cur.edges, nextEdge] })
  }

  const handleRemoveDynamicOutput = (nodeId: string, portId: string) => {
    const cur = currentBoard()
    if (!cur) return
    const sourceNode = cur.nodes.find((n) => n.id === nodeId)
    if (!sourceNode) return
    const removed = buildDynamicOutputRemoval(sourceNode, portId)
    if (!removed) return

    const prunedSet = new Set(removed.prunedPorts)
    const nextNodes = cur.nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, ...removed.dataPatch } } : n
    )
    const nextEdges = cur.edges.filter(
      (e) => !(e.fromNodeId === nodeId && prunedSet.has(e.fromPort))
    )
    persistBoard({ ...cur, nodes: nextNodes, edges: nextEdges })
  }

  const clipboard = useGraphClipboardProps({
    scope: 'storyboard',
    nodes: activeBoard?.nodes ?? [],
    edges: activeBoard?.edges ?? [],
    insert: ({ nodes, edges }) => {
      const cur = currentBoard()
      if (!cur || !nodes.length) return []
      cmdHistory.execute(createPasteNodesCommand(cur, nodes, edges, runApplyBoard))
      const ids = nodes.map((n) => n.id)
      setSelectedNodeId(ids[0] ?? null)
      setSelectedNodeIds(ids)
      return ids
    }
  })

  const duplicateNode = (node: StoryNode) => {
    clipboard.onDuplicateNodes([node.id])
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
    persistBoard({ ...activeBoard, nodes: nextNodes }, `Align ${picked.length} nodes ${axis}`)
  }

  /**
   * Test-runs the board as it is right now: saves the latest edit first, drops any older run of this
   * board still waiting, and starts fresh — from the entry node, or from `startNodeId`. Chat test runs
   * continue the chat that is open instead of opening a new chat every time.
   */
  const testPlayBoard = async (startNodeId: string | null = null) => {
    if (!activeBoard) return
    const latest = latestBoardRef.current?.id === activeBoard.id ? latestBoardRef.current : activeBoard
    if (!isEmbedded) {
      const saved = await engine('storyboards.save', {
        world: resolveBoardWorld(latest),
        storyboard: latest,
        previousId: latest.id
      }).catch(failed('Could not save storyboard before testing'))
      if (!saved) return
    }
    const test = { startNodeId }
    if (isStandalone) {
      useChatStoryboards.getState().launchTest(activeBoard.id, test)
      useApp.getState().setView('chat')
      return
    }
    usePlayMode.getState().enterStoryboard(activeBoard.id, { test })
    useApp.getState().setView('play')
  }
  const testFromNode =
    selectedNodeId && activeBoard?.nodes.some((n) => n.id === selectedNodeId)
      ? (activeBoard.nodes.find((n) => n.id === selectedNodeId) ?? null)
      : null

  const graphNodes = useMemo<GraphNodeItem<StoryNode>[]>(() => {
    if (!activeBoard) return []
    const entryId = storyboardEntryNodeId(activeBoard)
    return activeBoard.nodes.map((node) => {
      const meta = resolveStoryNodeMeta(node.kind)
      const badge = meta?.badge ?? node.kind.toUpperCase()
      const tone = meta?.tone ?? 'default'
      const card = getNodeCard(node.kind)
      const isVisual = isVisualDisplayNode(node.kind)
      const nodeRec = node.data as Record<string, unknown>
      const extParams = !isVisual && !isStageNode(node.kind) ? (boardNodeRegistry.get(node.kind)?.params ?? []) : []
      const paramSpecs = extParams.length
        ? buildParamSettingSpecs(extParams, nodeRec, new Set(), (patch) => updateNodeById(node.id, {}, patch as Partial<StoryNode['data']>))
        : []
      const tabs = settingTabs(paramSpecs)
      const tab = tabs.find((t) => t.id === nodeRec[SETTINGS_TAB_KEY]) ?? tabs[0]
      const foldOpen = tabs.length > 0 ? nodeRec[SETTINGS_OPEN_KEY] !== false : nodeRec[SETTINGS_OPEN_KEY] === true
      const shownParams = !paramSpecs.length
        ? undefined
        : paramSpecs.length <= 2 && !tabs.length
          ? paramSpecs.map((p) => p.port)
          : foldOpen
            ? (tab ? tab.inputs : [...bySection(paramSpecs).values()].flat()).map((p) => ({ ...p.port, ...(tab?.headed ? { section: p.section } : {}) }))
            : []
      const hasFold = paramSpecs.length > 2 || tabs.length > 0
      return {
        id: node.id,
        title: node.title,
        badge: node.exposedFields?.length ? `${badge} · ${node.exposedFields.length} EXP` : badge,
        accentTone: tone,
        x: node.x,
        y: node.y,
        width: paramSpecs.length ? 356 : undefined,
        bodyHeight: card?.bodyHeight ?? (isVisual ? 82 : undefined),
        bodyFlush: isVisual,
        footerHeight: card?.footerHeight ?? 0,
        addOutputLabel: dynamicAddOutputLabel(node),
        isEntry: entryId === node.id,
        headerInput: paramSpecs.length > 0 ? true : undefined,
        collapsed: nodeRec[COLLAPSED_KEY] === true,
        ...(shownParams ? { inputs: shownParams } : {}),
        ...(hasFold
          ? {
              foldLabel: `Settings (${paramSpecs.length})`,
              foldAt: 0,
              foldOpen,
              ...(tab ? { foldTabs: tabs.map((t) => ({ id: t.id, label: t.label })), foldTab: tab.id } : {})
            }
          : {}),
        outputs: storyNodeOutputPorts(node, activeBoard.edges).map((p) => ({
          ...p,
          tone: p.tone && p.tone !== 'default' ? p.tone : 'alert',
          flow: 'event' as const,
          shape: 'flow' as const,
          typeLabel: 'Story Flow',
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
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={promptCreateNewBoard}>
              New Storyboard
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

  const allBoardOptions = [...boardById.values()].map((b) => ({
    value: b.id,
    label: b.title,
    group: b.worldId ? 'World Storyboards' : 'Global Storyboards',
    note: b.description || undefined
  }))
  const selectedMeta = selectedNode ? resolveStoryNodeMeta(selectedNode.kind) : null
  const selectedNodeWires = selectedNode
    ? activeBoard.edges.filter((e) => e.fromNodeId === selectedNode.id || e.toNodeId === selectedNode.id)
    : []
  const effectiveWorldId =
    activeBoard.targetWorldMode === 'specific' && activeBoard.targetWorldId ? activeBoard.targetWorldId : worldId
  const isRichStudioNode = Boolean(
    selectedMultiNodes.length <= 1 && selectedNode && (isStageNode(selectedNode.kind) || isVisualDisplayNode(selectedNode.kind))
  )

  const openNodeSlateFor = (nodeId: string) => {
    setSelectedNodeId(nodeId)
    setSelectedNodeIds([nodeId])
    setNodeSlateOpen(true)
  }

  const cardActions = (node: StoryNode): NodeCardFooterProps => ({
    node,
    boardById,
    openSubGraph,
    createAndLinkSubGraph,
    openSceneDirector: setDirectorNodeId
  })

  const directorNode = directorNodeId ? activeBoard.nodes.find((n) => n.id === directorNodeId) ?? null : null
  const Director = directorNode ? getNodeCard(directorNode.kind)?.Director : undefined
  if (directorNode && Director) {
    return (
      <Director
        worldId={effectiveWorldId}
        board={activeBoard}
        node={directorNode}
        history={cmdHistory.canvasHistory}
        onPatchNode={(patch, dataPatch, meta) => updateNodeById(directorNode.id, patch, dataPatch, undefined, meta)}
        onBack={() => setDirectorNodeId(null)}
      />
    )
  }

  if (isLogicBoard(activeBoard)) {
    return (
      <LogicBoardEditor
        board={activeBoard}
        worldId={worldId}
        allBoards={[...boardById.values()]}
        hideBoardBar={hideBoardBar || isEmbedded}
        onBack={onBack}
        onSave={(next) => void persistBoard(next)}
        onSelectBoard={(val) => {
          setBreadcrumbs([])
          setSelectedBoardId(val)
          setSelectedNodeId(null)
          setSelectedNodeIds([])
          setNodeSlateOpen(false)
        }}
        onCreateNew={promptCreateNewBoard}
        onDelete={
          isEmbedded
            ? undefined
            : () =>
                confirmDelete(
                  `Delete "${activeBoard.title}"?`,
                  'This logic board will be permanently removed.',
                  async () => {
                    const goneId = activeBoard.id
                    await engine('storyboards.delete', { world: resolveBoardWorld(activeBoard), id: goneId })
                    setOptimistic((prev) => {
                      if (!(goneId in prev)) return prev
                      const copy = { ...prev }
                      delete copy[goneId]
                      return copy
                    })
                    setBreadcrumbs([])
                    setSelectedBoardId(null)
                    setSelectedNodeId(null)
                    setSelectedNodeIds([])
                    setNodeSlateOpen(false)
                  }
                )
        }
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      {/* Unified Top Storyboard Bar */}
      {!hideBoardBar && !isEmbedded && (
        <StudioHeader
          className={boardToneStyle('storyboard').topBar}
          onBack={onBack}
          backLabel="Storyboard Studio"
          lead={
            <StoryboardSwitcher
              activeBoard={activeBoard}
              boards={[...boardById.values()]}
              worldId={worldId}
              onSelect={(val) => {
                setBreadcrumbs([])
                setSelectedBoardId(val)
                setSelectedNodeId(null)
                setSelectedNodeIds([])
                setNodeSlateOpen(false)
              }}
              onCreateNew={promptCreateNewBoard}
            />
          }
          name={activeBoard.title}
          onRename={(title) => persistBoard({ ...activeBoard, title }, 'Rename storyboard')}
          tags={activeBoard.tags ?? []}
          onTags={(tags) => persistBoard({ ...activeBoard, tags }, 'Tag storyboard')}
          tagSuggestions={boardTagSuggestions}
          description={activeBoard.description}
          onDescription={(description) => persistBoard({ ...activeBoard, description }, 'Describe storyboard', 'board:description')}
          onNew={promptCreateNewBoard}
          onSaveCopy={() => void saveBoardCopy(activeBoard).then((copy) => copy && setSelectedBoardId(copy.id))}
          portability={{
            ...(worldId
              ? {
                  onImport: () => void openPortableImportFromFiles('storyboard').catch(failed('Could not import storyboard')),
                  importLabel: 'Import Storyboard…',
                  onExport: () =>
                    openPortableExport({
                      items: [{ kind: 'storyboard', id: boardRef(activeBoard), title: activeBoard.title }]
                    }),
                  exportLabel: `Export "${activeBoard.title}"…`
                }
              : {}),
            onCopyRecipe: () =>
              void navigator.clipboard
                .writeText(formatStoryRecipe(activeBoard))
                .then(() => toast.success('Copied .storyrecipe', `"${activeBoard.title}" copied to clipboard`))
                .catch(failed('Could not copy .storyrecipe')),
            copyRecipeLabel: 'Copy .storyrecipe'
          }}
          onDelete={() =>
            confirmDelete(`Delete "${activeBoard.title}"?`, 'This storyboard graph will be removed.', async () => {
              const goneId = activeBoard.id
              await engine('storyboards.delete', { world: resolveBoardWorld(activeBoard), id: goneId })
              setOptimistic((prev) => {
                if (!(goneId in prev)) return prev
                const copy = { ...prev }
                delete copy[goneId]
                return copy
              })
              setBreadcrumbs([])
              setSelectedBoardId(null)
              setSelectedNodeId(null)
              setSelectedNodeIds([])
              setNodeSlateOpen(false)
            })
          }
          editorControls={
            <>
              <Button
                size="sm"
                variant={boardSlateOpen ? 'primary' : 'ghost'}
                icon={<Settings2 className="h-3.5 w-3.5" />}
                onClick={() => setBoardSlateOpen((v) => !v)}
              >
                Board Settings
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Play className="h-3.5 w-3.5" />}
                title={`Fresh test run of the current board from its start node${isStandalone ? ', continuing the chat you have open' : ''}`}
                onClick={() => void testPlayBoard(null)}
              >
                {isStandalone ? 'Run in Chat' : 'Test in Play View'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<SkipForward className="h-3.5 w-3.5" />}
                disabled={!testFromNode}
                title={
                  testFromNode
                    ? `Fresh test run starting at "${testFromNode.title}" (skips everything before it)`
                    : 'Select a node on the graph to test from that point'
                }
                onClick={() => testFromNode && void testPlayBoard(testFromNode.id)}
              >
                {testFromNode ? `From “${testFromNode.title.length > 18 ? `${testFromNode.title.slice(0, 17)}…` : testFromNode.title}”` : 'From Node'}
              </Button>
            </>
          }
        />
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
          editorId={`storyboard.${worldId || 'standalone'}.${activeBoard.id}`}
          history={cmdHistory.canvasHistory}
          initialCamera={liveViewportsRef.current.get(activeBoard.id) ?? activeBoard.viewport ?? null}
          onCameraChange={(cam) => {
            liveViewportsRef.current.set(activeBoard.id, cam)
            if (isEmbedded && onChangeEmbeddedBoard) return
            void engine('storyboards.saveViewport', {
              world: resolveBoardWorld(activeBoard),
              id: activeBoard.id,
              viewport: { ...cam, ...(selectedNodeId ? { lastSelectedNodeId: selectedNodeId } : {}) }
            }).catch(noteFailure('storyboards', 'Could not save the board viewport'))
          }}
          clipboard={clipboard}
          nodes={graphNodes}
          edges={graphEdges}
          entryNodeId={storyboardEntryNodeId(activeBoard)}
          templates={activeTemplates}
          selectedNodeId={selectedNodeId}
          onSelectNode={(id) => {
            setSelectedNodeId(id)
            setNodeSlateOpen(Boolean(id))
          }}
          onSelectNodes={(ids) => {
            setSelectedNodeIds([...ids])
            if (ids.length > 0) setNodeSlateOpen(true)
            else setNodeSlateOpen(false)
          }}
          onMoveNodes={(positions) => {
            const cur = currentBoard()
            if (!cur) return
            cmdHistory.execute(
              createMoveNodesCommand(cur, positions, runApplyBoard, (nId) => {
                const item = graphNodes.find((x) => x.id === nId)
                return item ? measureNodeHeight(item, graphEdges) : 96
              })
            )
          }}
          onReorderPortEdges={(fromNodeId, fromPort, orderedEdgeIds, arrangedPositions) => {
            const cur = currentBoard()
            if (!cur) return
            cmdHistory.execute(
              createReorderPortEdgesCommand(cur, fromNodeId, fromPort, orderedEdgeIds, arrangedPositions, runApplyBoard)
            )
          }}
          onConnect={(fromNodeId, fromPort, toNodeId) => {
            const cur = currentBoard()
            if (!cur) return
            const nextEdge: StoryEdge = {
              id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              fromNodeId,
              fromPort,
              toNodeId
            }
            cmdHistory.execute(createConnectEdgeCommand(cur, nextEdge, runApplyBoard))
          }}
          onDisconnect={(edgeId) => {
            const cur = currentBoard()
            if (!cur) return
            cmdHistory.execute(createDisconnectEdgeCommand(cur, edgeId, runApplyBoard))
          }}
          onAddNode={(kind, at, autoConnectFrom) => {
            const cur = currentBoard()
            if (!cur) return
            const k = kind as StoryNodeKind
            const meta = resolveStoryNodeMeta(k)
            const id = `${k}_${Date.now().toString(36)}`
            const node: StoryNode = {
              id,
              kind: k,
              title: meta?.label ?? 'Beat',
              x: at.x,
              y: at.y,
              data: meta ? meta.defaultData() : {}
            }
            const autoEdge: StoryEdge | null = autoConnectFrom
              ? {
                  id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  fromNodeId: autoConnectFrom.fromNodeId,
                  fromPort: autoConnectFrom.fromPort,
                  toNodeId: id
                }
              : null
            cmdHistory.execute(createAddNodeCommand(cur, node, autoEdge, runApplyBoard))
            setSelectedNodeId(id)
            setSelectedNodeIds([id])
            setNodeSlateOpen(true)
          }}
          onAddDynamicOutput={handleAddDynamicOutput}
          onConnectNewDynamicOutput={handleConnectNewDynamicOutput}
          onRemoveDynamicOutput={handleRemoveDynamicOutput}
          onToggleFold={(nodeId) => {
            const curOpen = graphNodes.find((x) => x.id === nodeId)?.foldOpen ?? false
            updateNodeById(nodeId, {}, { [SETTINGS_OPEN_KEY]: !curOpen } as Partial<StoryNode['data']>)
          }}
          onPickFoldTab={(nodeId, tabId) => {
            updateNodeById(nodeId, {}, { [SETTINGS_OPEN_KEY]: true, [SETTINGS_TAB_KEY]: tabId } as Partial<StoryNode['data']>)
          }}
          onSetCollapsed={(nodeIds, collapsed) => {
            const cur = currentBoard()
            if (!cur) return
            const idSet = new Set(nodeIds)
            persistBoard(
              {
                ...cur,
                nodes: cur.nodes.map((n) => (idSet.has(n.id) ? { ...n, data: { ...n.data, [COLLAPSED_KEY]: collapsed } } : n))
              },
              collapsed ? 'Collapse nodes' : 'Expand nodes'
            )
          }}
          onDeleteNodes={(ids) => {
            const cur = currentBoard()
            if (!cur) return
            const gone = new Set(ids)
            cmdHistory.execute(createDeleteNodesCommand(cur, ids, runApplyBoard))
            if (selectedNodeId && gone.has(selectedNodeId)) setSelectedNodeId(null)
            setSelectedNodeIds((prev) => prev.filter((id) => !gone.has(id)))
          }}
          onNodeDoubleClick={(item) => {
            const n = item.data
            const onOpen = getNodeCard(n.kind)?.onOpen
            if (onOpen) onOpen(cardActions(n))
            else openNodeSlateFor(n.id)
          }}
          onEditNode={(item) => openNodeSlateFor(item.data.id)}
          extraNodeMenuItems={(item, selection): MenuItem[] => {
            const n = item.data
            const out: MenuItem[] = []
            const clip = useStageClipboard.getState()
            const targets = selection.includes(n.id) ? selection : [n.id]
            const targetCount = targets.length
            const card = getNodeCard(n.kind)

            if (card?.menuItemsTop) out.push(...card.menuItemsTop(cardActions(n)))

            if (isVisualDisplayNode(n.kind)) {
              out.push({
                label: previewNodeIds[n.id] ? 'Hide Scene Preview' : 'Attach Scene Preview',
                icon: <Eye className="h-3.5 w-3.5 text-accent" />,
                onSelect: () => toggleNodePreview(n.id)
              })
            }

            out.push({
              label: 'Copy Properties…',
              icon: <Copy className="h-3.5 w-3.5 text-accent" />,
              onSelect: () => setCopyPropsNode(n)
            })

            if (clip.bundle) {
              const bundle = clip.bundle
              const summary =
                bundle.keys.length > 2
                  ? `${bundle.keys.length} groups`
                  : bundle.keys.map((k) => NODE_SECTION_LABELS[k]).join(' + ')
              out.push({
                label:
                  targetCount > 1
                    ? `Paste ${summary} (${targetCount} nodes)`
                    : `Paste ${summary} (${bundle.fromTitle})`,
                icon: <ClipboardPaste className="h-3.5 w-3.5 text-tint-cyan" />,
                onSelect: () => {
                  const cur = currentBoard()
                  if (!cur) return
                  const targetSet = new Set(targets)
                  persistBoard(
                    {
                      ...cur,
                      nodes: cur.nodes.map((nd) =>
                        targetSet.has(nd.id) ? { ...nd, data: { ...nd.data, ...structuredClone(bundle.patch) } } : nd
                      )
                    },
                    `Paste ${summary}`
                  )
                  toast.success(
                    `Pasted ${summary}`,
                    `Applied to ${targetCount === 1 ? `"${n.title}"` : `${targetCount} nodes`}`
                  )
                }
              })
            }

            if (card?.menuItems) out.push(...card.menuItems(cardActions(n)))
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
          toolbarExtra={
            <>
              <button
                type="button"
                title="Toggle node properties slate"
                onClick={() => setNodeSlateOpen((v) => !v)}
                className={`shell-slate flex h-8 items-center gap-1.5 border-l-2 px-2.5 font-ui text-[11.5px] font-semibold cursor-pointer ${
                  nodeSlateOpen
                    ? 'border-l-accent text-accent'
                    : 'border-l-line text-dim hover:text-ink'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {selectedMultiNodes.length > 1
                  ? `Selection (${selectedMultiNodes.length})`
                  : selectedNode
                    ? `Edit: ${selectedNode.title}`
                    : 'Inspector'}
              </button>
              {hideBoardBar && !isEmbedded && (
                <button
                  type="button"
                  title="Toggle storyboard settings & inputs"
                  onClick={() => setBoardSlateOpen((v) => !v)}
                  className={`shell-slate flex h-8 items-center gap-1.5 border-l-2 px-2.5 font-ui text-[11.5px] font-semibold cursor-pointer ${
                    boardSlateOpen
                      ? 'border-l-accent text-accent'
                      : 'border-l-line text-dim hover:text-ink'
                  }`}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Board
                </button>
              )}
            </>
          }
          canvasOverlayExtra={
            <>
              <GraphCanvasSlate
                open={nodeSlateOpen}
                storageKey="seven.graphSlate.node.v1"
                defaultDock="right"
                title={
                  selectedMultiNodes.length > 1
                    ? `Selection (${selectedMultiNodes.length} nodes)`
                    : selectedNode
                      ? selectedNode.title
                      : 'Node Studio'
                }
                tag={selectedMultiNodes.length > 1 ? 'SELECTION' : (selectedMeta?.badge ?? 'NODE')}
                defaultWidth={isRichStudioNode ? 620 : 440}
                defaultHeight={isRichStudioNode ? 620 : 540}
                minWidth={340}
                anchor="right"
                zIndex={40}
                onClose={() => {
                  setNodeSlateOpen(false)
                  setSelectedNodeId(null)
                  setSelectedNodeIds([])
                }}
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 font-ui text-[12px]">
                  {selectedMultiNodes.length > 1 ? (
                    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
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
                    </div>
                  ) : (
                    <NodeSettingsTab
                      worldId={effectiveWorldId}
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
                      openSceneDirector={(id) => setDirectorNodeId(id)}
                      setSelectedNodeId={setSelectedNodeId}
                      setSelectedNodeIds={setSelectedNodeIds}
                    />
                  )}
                </div>
              </GraphCanvasSlate>

              {!isEmbedded && (
                <GraphCanvasSlate
                  open={boardSlateOpen}
                  storageKey="seven.graphSlate.board.v1"
                  defaultDock="left"
                  title={activeBoard.title || 'Board Settings'}
                  tag="BOARD"
                  defaultWidth={420}
                  defaultHeight={560}
                  anchor="left"
                  zIndex={42}
                  onClose={() => setBoardSlateOpen(false)}
                >
                  <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 font-ui text-[12px]">
                    <BoardSettingsTab
                      activeBoard={activeBoard}
                      isStandalone={isStandalone}
                      inputsOpen={inputsOpen}
                      setInputsOpen={setInputsOpen}
                      persistBoard={persistBoard}
                      onSelectNode={openNodeSlateFor}
                      tagSuggestions={boardTagSuggestions}
                    />
                  </div>
                </GraphCanvasSlate>
              )}
            </>
          }

          renderNodeHeaderExtra={(item, isSelected) => {
            const n = item.data
            if (!isVisualDisplayNode(n.kind)) return null
            const open = Boolean(previewNodeIds[n.id])
            return (
              <button
                type="button"
                data-canvas-ui
                title={open ? 'Hide attached scene preview' : 'Preview scene attached to node'}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleNodePreview(n.id)
                }}
                className={`flex h-5 w-5 items-center justify-center transition-opacity cursor-pointer ${
                  open
                    ? 'opacity-100 text-accent'
                    : isSelected
                      ? 'opacity-100 text-dim hover:text-accent'
                      : 'opacity-0 group-hover/node:opacity-100 text-dim hover:text-accent'
                }`}
              >
                <Eye className="h-3 w-3" />
              </button>
            )
          }}
          renderNodeAttachedOverlay={(item) => {
            const n = item.data
            if (!previewNodeIds[n.id] || !isVisualDisplayNode(n.kind)) return null
            return (
              <NodeScenePreview
                node={n}
                onClose={() => toggleNodePreview(n.id)}
                onPickArt={(e) =>
                  openArtMenu(e, {
                    title: `Backdrop — ${n.title}`,
                    prompt: n.data.text || n.data.caption || `${activeBoard.title} — ${n.title}`,
                    currentImage: n.data.image || null,
                    onPicked: (assetId) => updateNodeById(n.id, {}, { image: assetId || undefined })
                  })
                }
                onClearArt={n.data.image ? () => updateNodeById(n.id, {}, { image: undefined }) : undefined}
                onOpenDirector={getNodeCard(n.kind)?.Director ? () => setDirectorNodeId(n.id) : undefined}
              />
            )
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
            <NodeCardFooter {...cardActions(item.data)} />
          )}
        />
      </div>
      <CopyPropertiesModal node={copyPropsNode} onClose={() => setCopyPropsNode(null)} />
    </div>
  )
}
