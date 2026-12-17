import { boardNodeRegistry } from '../../extensions/nodes/registry'
import { builtinBoardNode } from './catalog'
import { interactivePropPorts } from './stageElements'
import type { StoryNode, StoryPortSpec, Storyboard } from './types'

/**
 * Computes the typed output port sockets for any StoryNode.
 * Shared identically by the reusable Node Graph Editor AND the Storyboard Runner!
 */
export function storyNodeOutputPorts(node: StoryNode): StoryPortSpec[] {
  // A built-in node class gives its whole port list itself.
  const builtin = builtinBoardNode(node.kind)
  if (builtin) {
    const ports = builtin.getOutputs ? builtin.getOutputs(node.data as Record<string, unknown>) : builtin.outputs
    return ports.map((p) => ({ id: p.id, label: p.label, tone: p.tone ?? 'default' }))
  }

  // Extension nodes — append interactive `branch` Stage Prop ports onto ANY stage node automatically!
  const propPorts = interactivePropPorts(
    node.data.props,
    node.data.lines?.map((l) => l.props)
  )

  const extDef = boardNodeRegistry.get(node.kind)
  if (extDef) {
    const extPorts = extDef.getOutputs
      ? extDef.getOutputs(node.data as Record<string, unknown>)
      : extDef.outputs
    if (extPorts.length > 0) {
      return [
        ...extPorts.map((p) => ({ id: p.id, label: p.label, tone: p.tone ?? 'default' })),
        ...propPorts
      ]
    }
  }
  return [{ id: 'next', label: 'Next', tone: 'default' }, ...propPorts]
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
