import type { GraphEdgeDoc, PlacedGraphDoc, PlacedNodeDoc } from '../../graphTypes'
import type { StoryEdge, StoryNode, StoryNodeKind, Storyboard } from '../storyboards/types'
import { logicNodeRegistry } from '../../extensions/logicBoards/nodes'
import './nodes'

export interface LogicGraphDoc extends PlacedGraphDoc<PlacedNodeDoc> {
  id: string
  name: string
}

/** True when a board uses typed `logicNodeRegistry` nodes (anchored by `logic_root`). */
export function isTypedLogicGraph(board: Storyboard): boolean {
  return board.nodes.some((n) => String(n.kind) === 'logic_root' || logicNodeRegistry.has(n.kind))
}

/** Converts a persisted Logic Board (`Storyboard` with `boardKind: 'logic'`) into a `PlacedGraphDoc` for `useGraphDocEditor`. */
export function storyboardToLogicGraphDoc(board: Storyboard): LogicGraphDoc {
  const hasRoot = board.nodes.some((n) => String(n.kind) === 'logic_root')
  const nodes: PlacedNodeDoc[] = board.nodes.map((n) => ({
    id: n.id,
    kind: n.kind,
    x: n.x,
    y: n.y,
    params: {
      ...(n.data as Record<string, unknown>),
      ...(n.title ? { label: n.title } : {}),
      ...(String(n.kind) === 'logic_root' && board.inputs?.length
        ? {
            boardInputs: board.inputs.map((inp) => ({
              key: inp.key,
              label: inp.label,
              type: inp.kind === 'text' ? 'string' : inp.kind === 'number' ? 'float' : inp.kind === 'boolean' ? 'bool' : inp.kind === 'actor' ? 'entity' : inp.kind
            }))
          }
        : {})
    }
  }))

  if (!hasRoot) {
    nodes.unshift({
      id: 'root',
      kind: 'logic_root',
      x: 60,
      y: 140,
      params: {
        label: 'On Trigger',
        ...(board.inputs?.length
          ? {
              boardInputs: board.inputs.map((inp) => ({
                key: inp.key,
                label: inp.label,
                type: inp.kind === 'text' ? 'string' : inp.kind === 'number' ? 'float' : inp.kind === 'boolean' ? 'bool' : inp.kind === 'actor' ? 'entity' : inp.kind
              }))
            }
          : {})
      }
    })
  }

  const edges: GraphEdgeDoc[] = board.edges.map((e) => ({
    id: e.id,
    fromNodeId: e.fromNodeId,
    fromPort: e.fromPort || 'next',
    toNodeId: e.toNodeId,
    toPort: e.toPort || 'exec'
  }))

  return {
    id: board.id,
    name: board.title,
    nodes,
    edges
  }
}

/** Writes an edited `LogicGraphDoc` back into the persisted `Storyboard` record cleanly without data loss. */
export function applyLogicGraphDoc(board: Storyboard, doc: LogicGraphDoc): Storyboard {
  const root = doc.nodes.find((n) => n.kind === 'logic_root') ?? doc.nodes[0]
  const nodes: StoryNode[] = doc.nodes.map((n) => {
    const def = logicNodeRegistry.get(n.kind)
    const { label, boardInputs: _bi, ...restParams } = n.params
    return {
      id: n.id,
      kind: n.kind as StoryNodeKind,
      title: typeof label === 'string' && label.trim() ? label : (def?.label ?? n.kind),
      x: Math.round(n.x),
      y: Math.round(n.y),
      data: restParams as StoryNode['data']
    }
  })

  const edges: StoryEdge[] = doc.edges.map((e) => ({
    id: e.id,
    fromNodeId: e.fromNodeId,
    fromPort: e.fromPort,
    toNodeId: e.toNodeId,
    ...(e.toPort ? { toPort: e.toPort } : {})
  }))

  return {
    ...board,
    boardKind: 'logic',
    entryNodeId: root?.id ?? board.entryNodeId,
    nodes,
    edges,
    updatedAt: Date.now()
  }
}
