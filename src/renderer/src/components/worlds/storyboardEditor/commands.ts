import { isOrderedStoryPort, type Storyboard, type StoryEdge, type StoryNode, type StoryNodeData } from '@shared/game/storyboards'
import type { EditorCommand } from '../../../lib/commandHistory'
import { insertOrderedEdgeByY, reorderPortEdges, syncOrderedEdgesFromCanvasMove } from '../../nodeGraph/orderedPorts'

export type ApplyBoardFn = (board: Storyboard) => void

/**
 * Concrete Command Pattern implementation for any undoable Storyboard graph or scene edit.
 * Captures immutable `before` and `after` board snapshots so `execute()` and `undo()` are
 * always exact, reversible, and safe even after rapid edits or coalescing.
 */
export class BoardMutationCommand implements EditorCommand {
  readonly label: string
  readonly mergeKey?: string
  private readonly before: Storyboard
  private readonly after: Storyboard
  private readonly apply: ApplyBoardFn

  constructor(
    label: string,
    before: Storyboard,
    after: Storyboard,
    apply: ApplyBoardFn,
    mergeKey?: string
  ) {
    this.label = label
    this.mergeKey = mergeKey
    this.before = structuredClone(before)
    this.after = structuredClone(after)
    this.apply = apply
  }

  execute(): void {
    this.apply(structuredClone(this.after))
  }

  undo(): void {
    this.apply(structuredClone(this.before))
  }

  mergeWith(next: EditorCommand): EditorCommand {
    if (next instanceof BoardMutationCommand) {
      return new BoardMutationCommand(next.label, this.before, next.after, next.apply, next.mergeKey)
    }
    return {
      label: next.label,
      mergeKey: next.mergeKey,
      execute: () => next.execute(),
      undo: () => this.undo()
    }
  }
}

export function createMoveNodesCommand(
  board: Storyboard,
  positions: Record<string, { x: number; y: number }>,
  apply: ApplyBoardFn,
  heightOf?: (nodeId: string) => number
): BoardMutationCommand {
  const count = Object.keys(positions).length
  const syncedEdges = syncOrderedEdgesFromCanvasMove(
    board.nodes,
    board.edges,
    positions,
    (nId, pId) => isOrderedStoryPort(board, nId, pId),
    heightOf
  )
  const next: Storyboard = {
    ...board,
    nodes: board.nodes.map((n) => (positions[n.id] ? { ...n, x: positions[n.id].x, y: positions[n.id].y } : n)),
    ...(syncedEdges ? { edges: syncedEdges } : {})
  }
  return new BoardMutationCommand(
    count === 1 ? 'Move node' : `Move ${count} nodes`,
    board,
    next,
    apply
  )
}

export function createReorderPortEdgesCommand(
  board: Storyboard,
  fromNodeId: string,
  fromPort: string,
  orderedEdgeIds: readonly string[],
  arrangedPositions: Record<string, { x: number; y: number }> | undefined,
  apply: ApplyBoardFn
): BoardMutationCommand {
  const next: Storyboard = {
    ...board,
    edges: reorderPortEdges(board.edges, fromNodeId, fromPort, orderedEdgeIds),
    ...(arrangedPositions
      ? {
          nodes: board.nodes.map((n) => (arrangedPositions[n.id] ? { ...n, x: arrangedPositions[n.id].x, y: arrangedPositions[n.id].y } : n))
        }
      : {})
  }
  return new BoardMutationCommand('Reorder steps', board, next, apply)
}

export function createAddNodeCommand(
  board: Storyboard,
  node: StoryNode,
  autoConnectEdge: StoryEdge | null,
  apply: ApplyBoardFn
): BoardMutationCommand {
  const orderedSource = autoConnectEdge ? isOrderedStoryPort(board, autoConnectEdge.fromNodeId, autoConnectEdge.fromPort) : false
  const nextEdges = autoConnectEdge
    ? orderedSource
      ? [...board.edges, autoConnectEdge]
      : [
          ...board.edges.filter(
            (e) => !(e.fromNodeId === autoConnectEdge.fromNodeId && e.fromPort === autoConnectEdge.fromPort)
          ),
          autoConnectEdge
        ]
    : board.edges
  const next: Storyboard = {
    ...board,
    nodes: [...board.nodes, node],
    edges: nextEdges,
    entryNodeId: board.entryNodeId || node.id
  }
  return new BoardMutationCommand(`Add ${node.title}`, board, next, apply)
}

export function createDeleteNodesCommand(
  board: Storyboard,
  ids: readonly string[],
  apply: ApplyBoardFn
): BoardMutationCommand {
  const gone = new Set(ids)
  const nextNodes = board.nodes.filter((n) => !gone.has(n.id))
  const nextEdges = board.edges.filter((e) => !gone.has(e.fromNodeId) && !gone.has(e.toNodeId))
  const next: Storyboard = {
    ...board,
    nodes: nextNodes,
    edges: nextEdges,
    entryNodeId: gone.has(board.entryNodeId) ? (nextNodes[0]?.id ?? '') : board.entryNodeId
  }
  return new BoardMutationCommand(
    ids.length === 1 ? 'Delete node' : `Delete ${ids.length} nodes`,
    board,
    next,
    apply
  )
}

export function createConnectEdgeCommand(
  board: Storyboard,
  edge: StoryEdge,
  apply: ApplyBoardFn
): BoardMutationCommand {
  if (isOrderedStoryPort(board, edge.fromNodeId, edge.fromPort)) {
    const next: Storyboard = { ...board, edges: insertOrderedEdgeByY(board.nodes, board.edges, edge) }
    return new BoardMutationCommand('Add sequence step', board, next, apply)
  }
  const filtered = board.edges.filter((e) => !(e.fromNodeId === edge.fromNodeId && e.fromPort === edge.fromPort))
  const next: Storyboard = { ...board, edges: [...filtered, edge] }
  return new BoardMutationCommand('Connect wire', board, next, apply)
}

export function createDisconnectEdgeCommand(
  board: Storyboard,
  edgeId: string,
  apply: ApplyBoardFn
): BoardMutationCommand {
  const next: Storyboard = { ...board, edges: board.edges.filter((e) => e.id !== edgeId) }
  return new BoardMutationCommand('Disconnect wire', board, next, apply)
}

export function createPatchNodeCommand(
  board: Storyboard,
  nodeId: string,
  patch: Partial<StoryNode>,
  dataPatch: Partial<StoryNodeData> | undefined,
  prunePortId: string | undefined,
  apply: ApplyBoardFn,
  options?: { label?: string; mergeKey?: string }
): BoardMutationCommand {
  const target = board.nodes.find((n) => n.id === nodeId)
  const nextNodes = board.nodes.map((n) =>
    n.id === nodeId ? { ...n, ...patch, data: dataPatch ? { ...n.data, ...dataPatch } : n.data } : n
  )
  const nextEdges = prunePortId
    ? board.edges.filter((e) => !(e.fromNodeId === nodeId && e.fromPort === prunePortId))
    : board.edges
  const next: Storyboard = { ...board, nodes: nextNodes, edges: nextEdges }
  const label = options?.label ?? `Edit ${target?.title ?? 'node'}`
  const mergeKey = options?.mergeKey ?? `patch:${nodeId}:${Object.keys(patch).join(',')}:${Object.keys(dataPatch ?? {}).join(',')}`
  return new BoardMutationCommand(label, board, next, apply, mergeKey)
}

export function createPasteNodesCommand(
  board: Storyboard,
  nodes: readonly StoryNode[],
  edges: readonly StoryEdge[],
  apply: ApplyBoardFn
): BoardMutationCommand {
  const next: Storyboard = {
    ...board,
    nodes: [...board.nodes, ...nodes],
    edges: [...board.edges, ...edges],
    entryNodeId: board.entryNodeId || nodes[0]?.id || ''
  }
  return new BoardMutationCommand(
    nodes.length === 1 ? `Paste ${nodes[0].title}` : `Paste ${nodes.length} nodes`,
    board,
    next,
    apply
  )
}
