import { boardNodeRegistry } from '../../extensions/nodes/registry'
import { builtinBoardNode, isMissingNode } from './catalog'
import { interactivePropPorts } from './stageElements'
import type { StoryNode, StoryPortSpec, Storyboard } from './types'

/**
 * Computes the typed output port sockets for any StoryNode.
 * Shared identically by the reusable Node Graph Editor AND the Storyboard Runner!
 * A missing node has a port for each of its wires in `edges`, so they still show.
 */
export function storyNodeOutputPorts(node: StoryNode, edges: Storyboard['edges'] = []): StoryPortSpec[] {
  if (isMissingNode(node.kind)) {
    const wired = edges.filter((e) => e.fromNodeId === node.id).map((e) => e.fromPort)
    return [...new Set(['next', ...wired])].map((id) => ({ id, label: id === 'next' ? 'Next' : id, tone: 'default' }))
  }

  // A built-in node class gives its whole port list itself.
  const builtin = builtinBoardNode(node.kind)
  if (builtin) {
    const ports = builtin.getOutputs ? builtin.getOutputs(node.data as Record<string, unknown>) : builtin.outputs
    return ports.map((p) => ({
      id: p.id,
      label: p.label,
      tone: p.tone ?? 'default',
      ...(p.hint ? { hint: p.hint } : {}),
      ...(p.ordered ? { ordered: true } : {}),
      ...(p.addStepLabel ? { addStepLabel: p.addStepLabel } : {})
    }))
  }

  // Extension nodes — append interactive `branch` Stage Prop ports onto ANY stage node automatically!
  const propPorts = interactivePropPorts(
    Array.isArray(node.data.props) ? node.data.props : undefined,
    Array.isArray(node.data.lines) ? node.data.lines.map((l) => l.props) : undefined
  )

  const extDef = boardNodeRegistry.get(node.kind)
  if (extDef) {
    const extPorts = extDef.getOutputs
      ? extDef.getOutputs(node.data as Record<string, unknown>)
      : extDef.outputs
    if (extPorts.length > 0) {
      return [
        ...extPorts.map((p) => ({
          id: p.id,
          label: p.label,
          tone: p.tone ?? 'default',
          ...(p.hint ? { hint: p.hint } : {}),
          ...(p.ordered ? { ordered: true } : {}),
          ...(p.addStepLabel ? { addStepLabel: p.addStepLabel } : {})
        })),
        ...propPorts
      ]
    }
  }
  return [{ id: 'next', label: 'Next', tone: 'default' }, ...propPorts]
}

/** True when output `portId` on `nodeId` is an ordered multi-step port (`Sequence.then`, `Selector.try`, `Parallel.branches`). */
export function isOrderedStoryPort(board: Pick<Storyboard, 'nodes'>, nodeId: string, portId: string): boolean {
  const node = board.nodes.find((n) => n.id === nodeId)
  if (!node) return false
  return storyNodeOutputPorts(node).some((p) => p.id === portId && p.ordered === true)
}

/**
 * The board's entry: always its root — the first node (in creation order) that no wire leads into.
 * A board whose every node has an incoming wire starts at its first node.
 */
export function storyboardEntryNodeId(board: Pick<Storyboard, 'nodes' | 'edges'>): string {
  const targets = new Set(board.edges.map((e) => e.toNodeId))
  return board.nodes.find((n) => !targets.has(n.id))?.id ?? board.nodes[0]?.id ?? ''
}

export function nextNodeForPort(board: Storyboard, fromNodeId: string, fromPort: string): StoryNode | null {
  const node = board.nodes.find((n) => n.id === fromNodeId)
  const def = node ? boardNodeRegistry.get(node.kind) : undefined
  const port = node && def?.routeOutput ? def.routeOutput(node.data as Record<string, unknown>, fromPort) : fromPort
  const edge = board.edges.find((e) => e.fromNodeId === fromNodeId && e.fromPort === port)
  if (!edge) return null
  return board.nodes.find((n) => n.id === edge.toNodeId) ?? null
}

/** All target nodes connected to `fromNodeId.fromPort` in exact stored step order (for ordered multi-step ports). */
export function nextNodesForPort(board: Storyboard, fromNodeId: string, fromPort: string): StoryNode[] {
  const node = board.nodes.find((n) => n.id === fromNodeId)
  const def = node ? boardNodeRegistry.get(node.kind) : undefined
  const port = node && def?.routeOutput ? def.routeOutput(node.data as Record<string, unknown>, fromPort) : fromPort
  const byId = new Map(board.nodes.map((n) => [n.id, n]))
  return board.edges
    .filter((e) => e.fromNodeId === fromNodeId && e.fromPort === port)
    .map((e) => byId.get(e.toNodeId))
    .filter((n): n is StoryNode => Boolean(n))
}
