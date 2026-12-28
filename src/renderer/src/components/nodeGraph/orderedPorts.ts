import type { Point2D } from '../canvasEditor'
import { DEFAULT_NODE_WIDTH, measureNodeHeight, measureNodeWidth, NODE_HEADER_HEIGHT } from './layout'
import type { GraphEdgeItem, GraphNodeItem } from './types'

const STEP_COL_GAP = 108
const STEP_ROW_GAP = 36

/**
 * Replaces the relative order of outgoing edges on `(fromNodeId, fromPort)` with `orderedEdgeIds`,
 * preserving all other edges in the graph untouched.
 */
export function reorderPortEdges<E extends { id: string; fromNodeId: string; fromPort: string }>(
  edges: readonly E[],
  fromNodeId: string,
  fromPort: string,
  orderedEdgeIds: readonly string[]
): E[] {
  const portEdges = edges.filter((e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort)
  if (portEdges.length <= 1) return [...edges]
  const byId = new Map(portEdges.map((e) => [e.id, e]))
  const reordered: E[] = []
  for (const id of orderedEdgeIds) {
    const found = byId.get(id)
    if (found) {
      reordered.push(found)
      byId.delete(id)
    }
  }
  for (const leftover of byId.values()) reordered.push(leftover)

  let cursor = 0
  return edges.map((e) => (e.fromNodeId === fromNodeId && e.fromPort === fromPort ? reordered[cursor++] : e))
}

/**
 * Inserts a newly connected wire onto an `ordered` output port at the vertical Y position of its target node
 * relative to existing steps on that port (or appends at the end when `appendAtEnd` is true).
 */
export function insertOrderedEdgeByY<
  N extends { id: string; y: number },
  E extends { id: string; fromNodeId: string; fromPort: string; toNodeId: string }
>(nodes: readonly N[], edges: readonly E[], newEdge: E, appendAtEnd = false): E[] {
  if (appendAtEnd) return [...edges, newEdge]
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const targetY = byId.get(newEdge.toNodeId)?.y ?? Infinity
  const siblings = edges.filter((e) => e.fromNodeId === newEdge.fromNodeId && e.fromPort === newEdge.fromPort)
  if (!siblings.length) return [...edges, newEdge]

  // Find the first sibling whose target sits strictly below `targetY`
  const insertBeforeEdge = siblings.find((sib) => (byId.get(sib.toNodeId)?.y ?? Infinity) > targetY)
  if (!insertBeforeEdge) return [...edges, newEdge]
  const idx = edges.indexOf(insertBeforeEdge)
  return [...edges.slice(0, idx), newEdge, ...edges.slice(idx)]
}

/**
 * Computes the exclusive downstream node cluster owned solely by one step target `rootTargetId`
 * (stopping at any node shared with another step or outside branch) so vertical auto-arrange shifts
 * a step and its private chain together without disturbing shared downstream nodes.
 */
function exclusiveClusterOf<E extends { fromNodeId: string; toNodeId: string }>(
  rootTargetId: string,
  siblingRoots: ReadonlySet<string>,
  sourceNodeId: string,
  edges: readonly E[]
): Set<string> {
  const incoming = new Map<string, Set<string>>()
  const outgoing = new Map<string, string[]>()
  for (const e of edges) {
    if (!incoming.has(e.toNodeId)) incoming.set(e.toNodeId, new Set())
    incoming.get(e.toNodeId)!.add(e.fromNodeId)
    const outs = outgoing.get(e.fromNodeId)
    if (outs) outs.push(e.toNodeId)
    else outgoing.set(e.fromNodeId, [e.toNodeId])
  }

  const cluster = new Set<string>([rootTargetId])
  const queue = [rootTargetId]
  while (queue.length) {
    const cur = queue.shift()!
    for (const nxt of outgoing.get(cur) ?? []) {
      if (nxt === sourceNodeId || siblingRoots.has(nxt) || cluster.has(nxt)) continue
      const parents = incoming.get(nxt)
      if (parents && [...parents].every((p) => cluster.has(p))) {
        cluster.add(nxt)
        queue.push(nxt)
      }
    }
  }
  return cluster
}

/**
 * Vertically arranges the target nodes (and their exclusive sub-chains) connected to an `ordered` output port
 * so top-to-bottom on the canvas matches `1..N` execution order without overlapping.
 */
export function arrangeOrderedPortTargets<N extends GraphNodeItem, E extends GraphEdgeItem>(
  nodes: readonly N[],
  edges: readonly E[],
  fromNodeId: string,
  fromPort: string
): Record<string, Point2D> {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const source = byId.get(fromNodeId)
  if (!source) return {}

  const portEdges = edges.filter((e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort)
  const orderedTargetIds: string[] = []
  for (const e of portEdges) {
    if (byId.has(e.toNodeId) && !orderedTargetIds.includes(e.toNodeId)) {
      orderedTargetIds.push(e.toNodeId)
    }
  }
  if (orderedTargetIds.length <= 1) return {}

  const siblingSet = new Set(orderedTargetIds)
  const minRightX = source.x + measureNodeWidth(source) + STEP_COL_GAP
  const startY = Math.min(source.y, ...orderedTargetIds.map((id) => byId.get(id)!.y))

  const positions: Record<string, Point2D> = {}
  let cursorY = startY

  for (const targetId of orderedTargetIds) {
    const target = byId.get(targetId)!
    const cluster = exclusiveClusterOf(targetId, siblingSet, fromNodeId, edges)
    let minY = Infinity
    let maxY = -Infinity
    for (const id of cluster) {
      const n = byId.get(id)
      if (!n) continue
      if (n.y < minY) minY = n.y
      const bot = n.y + measureNodeHeight(n, edges)
      if (bot > maxY) maxY = bot
    }
    const clusterH = Math.max(measureNodeHeight(target, edges), maxY - minY)
    const dy = Math.round(cursorY - minY)
    const dx = target.x < source.x + measureNodeWidth(source) + 32 ? Math.round(minRightX - target.x) : 0

    for (const id of cluster) {
      const n = byId.get(id)
      if (!n) continue
      const nextX = n.x + dx
      const nextY = n.y + dy
      if (nextX !== n.x || nextY !== n.y) {
        positions[id] = { x: nextX, y: nextY }
      }
    }
    cursorY += clusterH + STEP_ROW_GAP
  }

  return positions
}

/**
 * Two-way canvas drag sync: when a user drags connected target nodes vertically past one another on the canvas,
 * updates any `ordered` port's outgoing edge order to match their new top-to-bottom Y centres.
 * Returns `null` when no ordered port changed order.
 */
export function syncOrderedEdgesFromCanvasMove<
  N extends { id: string; x: number; y: number },
  E extends { id: string; fromNodeId: string; fromPort: string; toNodeId: string }
>(
  nodes: readonly N[],
  edges: readonly E[],
  movedPositions: Readonly<Record<string, Point2D>>,
  isOrderedPort: (nodeId: string, portId: string) => boolean,
  heightOf: (nodeId: string) => number = () => NODE_HEADER_HEIGHT + 56
): E[] | null {
  const movedIds = Object.keys(movedPositions)
  if (!movedIds.length) return null

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const newCenterY = (id: string): number => {
    const n = byId.get(id)
    const y = movedPositions[id]?.y ?? n?.y ?? 0
    return y + heightOf(id) / 2
  }

  // Group edges by ordered `fromNodeId::fromPort`
  const groups = new Map<string, { fromNodeId: string; fromPort: string; list: E[] }>()
  for (const e of edges) {
    if (!isOrderedPort(e.fromNodeId, e.fromPort)) continue
    const key = `${e.fromNodeId}::${e.fromPort}`
    const g = groups.get(key)
    if (g) g.list.push(e)
    else groups.set(key, { fromNodeId: e.fromNodeId, fromPort: e.fromPort, list: [e] })
  }

  let nextEdges: E[] | null = null
  for (const { fromNodeId, fromPort, list } of groups.values()) {
    if (list.length < 2) continue
    if (!list.some((e) => e.toNodeId in movedPositions)) continue

    // Sort stably by target node's new vertical centre (ties keep their existing relative step order)
    const indexed = list.map((edge, index) => ({ edge, index, cy: newCenterY(edge.toNodeId) }))
    indexed.sort((a, b) => (Math.abs(a.cy - b.cy) > 0.5 ? a.cy - b.cy : a.index - b.index))
    const changed = indexed.some((item, i) => item.edge.id !== list[i].id)
    if (changed) {
      nextEdges = reorderPortEdges(nextEdges ?? edges, fromNodeId, fromPort, indexed.map((item) => item.edge.id))
    }
  }

  return nextEdges
}

/**
 * Clean canvas spawn point for a new step added via `+` on an `ordered` output port:
 * aligned with existing sibling steps and placed directly below the last step.
 */
export function nextOrderedStepSpawnPoint<N extends GraphNodeItem, E extends GraphEdgeItem>(
  nodes: readonly N[],
  edges: readonly E[],
  fromNodeId: string,
  fromPort: string
): Point2D {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const source = byId.get(fromNodeId)
  if (!source) return { x: 200, y: 140 }
  const defaultX = Math.round(source.x + measureNodeWidth(source) + STEP_COL_GAP)
  const portEdges = edges.filter((e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort)
  if (!portEdges.length) return { x: defaultX, y: Math.round(source.y) }

  let maxBottom = source.y
  let lastX = defaultX
  for (const e of portEdges) {
    const target = byId.get(e.toNodeId)
    if (!target) continue
    lastX = Math.round(Math.max(source.x + DEFAULT_NODE_WIDTH * 0.5, target.x))
    const bot = target.y + measureNodeHeight(target, edges)
    if (bot > maxBottom) maxBottom = bot
  }
  return { x: lastX, y: Math.round(maxBottom + STEP_ROW_GAP) }
}
