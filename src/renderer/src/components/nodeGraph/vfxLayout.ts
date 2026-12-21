import type { Point2D } from '../canvasEditor'
import { measureNodeHeight, measureNodeWidth } from './layout'
import type { GraphEdgeItem, GraphNodeItem } from './types'

const GAP_X = 72
const TRACK_GAP_X = 96
const GAP_Y = 56
const FEEDER_GAP_Y = 28
const ORIGIN_X = 80
const ORIGIN_Y = 60

/**
 * Unity-style horizontal VFX layout:
 * - `VFX Root` sits at top-left (`ORIGIN_X, ORIGIN_Y`).
 * - Every parallel layer / particle system starts strictly to the RIGHT of `VFX Root` and below it,
 *   laid out side-by-side in a horizontal row so Root wires sweep right and down without ever
 *   backtracking or crossing through nodes.
 * - Upstream data feeders (Noise, Vec2, Color, Curve, Shape, Motion) sit directly to the LEFT of
 *   the first node they feed, aligned vertically with that node.
 * - Sequential event chains (`A [On End] -> B`) step downward cleanly; fan-outs (`A [On End] -> B, C`)
 *   spread horizontally beneath `A` instead of piling into a vertical column.
 */
export function layoutVfxFlow<T>(
  nodes: readonly GraphNodeItem<T>[],
  edges: readonly GraphEdgeItem[],
  entryNodeId?: string
): Record<string, Point2D> {
  if (!nodes.length) return {}
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const positions: Record<string, Point2D> = {}

  const isEventPort = (node: GraphNodeItem<T>, portId: string | undefined, dir: 'in' | 'out'): boolean => {
    const list = dir === 'out' ? node.outputs : (node.inputs ?? [])
    return list.find((p) => p.id === portId)?.flow === 'event'
  }

  const eventOut = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  const eventIn = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  const dataParents = new Map<string, string[]>(nodes.map((n) => [n.id, []]))

  for (const e of edges) {
    const from = byId.get(e.fromNodeId)
    const to = byId.get(e.toNodeId)
    if (!from || !to || e.fromNodeId === e.toNodeId) continue
    if (isEventPort(from, e.fromPort, 'out') && isEventPort(to, e.toPort, 'in')) {
      if (!eventOut.get(from.id)!.includes(to.id)) eventOut.get(from.id)!.push(to.id)
      if (!eventIn.get(to.id)!.includes(from.id)) eventIn.get(to.id)!.push(from.id)
    } else {
      if (!dataParents.get(to.id)!.includes(from.id)) dataParents.get(to.id)!.push(from.id)
    }
  }

  const rootId =
    (entryNodeId && byId.has(entryNodeId) ? entryNodeId : undefined) ??
    nodes.find((n) => n.isEntry)?.id ??
    nodes[0].id
  const rootNode = byId.get(rootId)!

  // Identify event-graph nodes (Root + reachable via event wires + any detached node with event inputs)
  const eventNodes = new Set<string>([rootId])
  const q = [rootId]
  while (q.length) {
    const cur = q.shift()!
    for (const nxt of eventOut.get(cur) ?? []) {
      if (!eventNodes.has(nxt)) {
        eventNodes.add(nxt)
        q.push(nxt)
      }
    }
  }
  for (const n of nodes) {
    if (!eventNodes.has(n.id) && (n.inputs ?? []).some((p) => p.flow === 'event')) {
      eventNodes.add(n.id)
    }
  }

  // Assign each data feeder to the FIRST event node it connects to (directly or transitively)
  const feederOwner = new Map<string, { targetId: string; depth: number }>()
  const assignFeedersFor = (targetId: string, depth: number, visited: Set<string>) => {
    for (const parentId of dataParents.get(targetId) ?? []) {
      if (eventNodes.has(parentId) || visited.has(parentId)) continue
      visited.add(parentId)
      const prev = feederOwner.get(parentId)
      if (!prev) {
        feederOwner.set(parentId, { targetId, depth })
      } else if (prev.targetId === targetId && depth > prev.depth) {
        feederOwner.set(parentId, { targetId, depth })
      }
      assignFeedersFor(parentId, depth + 1, visited)
    }
  }

  // Build ordered event tree (each node claimed once by its first event parent)
  const claimed = new Set<string>([rootId])
  const childrenOf = new Map<string, string[]>()
  const buildTree = (id: string) => {
    const kids: string[] = []
    for (const nxt of eventOut.get(id) ?? []) {
      if (!claimed.has(nxt)) {
        claimed.add(nxt)
        kids.push(nxt)
      }
    }
    childrenOf.set(id, kids)
    for (const k of kids) buildTree(k)
  }
  buildTree(rootId)

  // Include any detached event heads as siblings beside Root's direct children
  const topHeads = [...(childrenOf.get(rootId) ?? [])]
  for (const id of eventNodes) {
    if (!claimed.has(id) && (eventIn.get(id) ?? []).length === 0) {
      claimed.add(id)
      topHeads.push(id)
      buildTree(id)
    }
  }
  for (const id of eventNodes) {
    if (!claimed.has(id)) {
      claimed.add(id)
      topHeads.push(id)
      childrenOf.set(id, [])
    }
  }

  // Traverse event nodes in left-to-right tree order so feeders bind to the leftmost node they first feed
  const orderedEventIds: string[] = []
  const collectOrder = (id: string) => {
    orderedEventIds.push(id)
    for (const k of childrenOf.get(id) ?? []) collectOrder(k)
  }
  for (const h of topHeads) collectOrder(h)
  for (const id of orderedEventIds) assignFeedersFor(id, 1, new Set([id]))

  // Helper: feeder columns belonging to a single event node
  const feedersFor = (targetId: string): Map<number, string[]> => {
    const byDepth = new Map<number, string[]>()
    for (const [fId, info] of feederOwner.entries()) {
      if (info.targetId !== targetId) continue
      const list = byDepth.get(info.depth)
      if (list) list.push(fId)
      else byDepth.set(info.depth, [fId])
    }
    return byDepth
  }

  // Measure the horizontal footprint of one event node + its left-side feeders
  const nodeWithFeedersWidth = (id: string): number => {
    const byDepth = feedersFor(id)
    let w = measureNodeWidth(byId.get(id)!)
    for (const list of byDepth.values()) {
      w += Math.max(...list.map((fId) => measureNodeWidth(byId.get(fId)!))) + GAP_X
    }
    return w
  }

  // Measure total horizontal width of an event subtree (siblings sit side-by-side horizontally)
  const subtreeWidth = (id: string): number => {
    const ownW = nodeWithFeedersWidth(id)
    const kids = childrenOf.get(id) ?? []
    if (!kids.length) return ownW
    const kidsW = kids.reduce((sum, k, i) => sum + subtreeWidth(k) + (i > 0 ? TRACK_GAP_X : 0), 0)
    return Math.max(ownW, kidsW)
  }

  // Place an event subtree starting at (leftX, topY)
  const placeSubtree = (id: string, leftX: number, topY: number) => {
    const byDepth = feedersFor(id)
    const maxDepth = byDepth.size ? Math.max(...byDepth.keys()) : 0
    let x = leftX
    let maxBlockH = measureNodeHeight(byId.get(id)!)

    // Place feeders directly to the LEFT of `id`, aligned with `topY`
    for (let d = maxDepth; d >= 1; d--) {
      const list = byDepth.get(d)
      if (!list?.length) continue
      const colW = Math.max(...list.map((fId) => measureNodeWidth(byId.get(fId)!)))
      let fy = topY
      for (const fId of list) {
        const fNode = byId.get(fId)!
        positions[fId] = { x: Math.round(x), y: Math.round(fy) }
        fy += measureNodeHeight(fNode) + FEEDER_GAP_Y
      }
      maxBlockH = Math.max(maxBlockH, fy - FEEDER_GAP_Y - topY)
      x += colW + GAP_X
    }

    positions[id] = { x: Math.round(x), y: Math.round(topY) }

    // Place chained children in a horizontal row cleanly below this node
    const kids = childrenOf.get(id) ?? []
    if (kids.length) {
      const childTopY = topY + maxBlockH + GAP_Y
      let cx = leftX
      for (const k of kids) {
        placeSubtree(k, cx, childTopY)
        cx += subtreeWidth(k) + TRACK_GAP_X
      }
    }
  }

  // Place VFX Root at top-left; horizontal row of tracks starts strictly to its right & below it
  const rootW = measureNodeWidth(rootNode)
  const rootH = measureNodeHeight(rootNode)
  positions[rootId] = { x: ORIGIN_X, y: ORIGIN_Y }

  const rowTopY = ORIGIN_Y + rootH + GAP_Y
  let cursorX = ORIGIN_X + rootW + TRACK_GAP_X

  for (const head of topHeads) {
    placeSubtree(head, cursorX, rowTopY)
    cursorX += subtreeWidth(head) + TRACK_GAP_X
  }

  // Any completely disconnected non-event nodes sit cleanly in the same horizontal row at the end
  for (const n of nodes) {
    if (positions[n.id]) continue
    positions[n.id] = { x: Math.round(cursorX), y: Math.round(rowTopY) }
    cursorX += measureNodeWidth(n) + GAP_X
  }

  return positions
}
