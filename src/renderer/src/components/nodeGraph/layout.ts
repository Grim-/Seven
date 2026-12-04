import type { Point2D, Rect2D } from '../canvasEditor'
import type { GraphEdgeItem, GraphNodeItem } from './types'

export const DEFAULT_NODE_WIDTH = 256
export const NODE_HEADER_HEIGHT = 36
export const NODE_BODY_BASE_HEIGHT = 54
export const NODE_PORT_ROW_HEIGHT = 26

export function measureBodyHeight(node: GraphNodeItem): number {
  return node.bodyHeight !== undefined ? Math.max(0, node.bodyHeight) : NODE_BODY_BASE_HEIGHT
}

export function measureFooterHeight(node: GraphNodeItem): number {
  return node.footerHeight !== undefined ? Math.max(0, node.footerHeight) : 0
}

export function measureNodeHeight(node: GraphNodeItem): number {
  if (node.height && node.height > 0) return node.height
  const extraAddRow = node.addOutputLabel ? 1 : 0
  const ports = Math.max(1, node.outputs.length + extraAddRow)
  return NODE_HEADER_HEIGHT + measureBodyHeight(node) + ports * NODE_PORT_ROW_HEIGHT + 10 + measureFooterHeight(node)
}

export function measureNodeWidth(node: GraphNodeItem): number {
  return node.width && node.width > 0 ? node.width : DEFAULT_NODE_WIDTH
}

export function inputPortPoint(node: GraphNodeItem, offset: Point2D = { x: 0, y: 0 }): Point2D {
  return {
    x: node.x + offset.x,
    y: node.y + offset.y + Math.round(NODE_HEADER_HEIGHT / 2)
  }
}

export function outputPortPoint(node: GraphNodeItem, portId: string, offset: Point2D = { x: 0, y: 0 }): Point2D {
  const idx = Math.max(0, node.outputs.findIndex((p) => p.id === portId))
  const w = measureNodeWidth(node)
  return {
    x: node.x + offset.x + w,
    y:
      node.y +
      offset.y +
      NODE_HEADER_HEIGHT +
      measureBodyHeight(node) +
      5 +
      idx * NODE_PORT_ROW_HEIGHT +
      Math.round(NODE_PORT_ROW_HEIGHT / 2)
  }
}

export function addOutputPortPoint(node: GraphNodeItem, offset: Point2D = { x: 0, y: 0 }): Point2D {
  const idx = node.outputs.length
  const w = measureNodeWidth(node)
  return {
    x: node.x + offset.x + w,
    y:
      node.y +
      offset.y +
      NODE_HEADER_HEIGHT +
      measureBodyHeight(node) +
      5 +
      idx * NODE_PORT_ROW_HEIGHT +
      Math.round(NODE_PORT_ROW_HEIGHT / 2)
  }
}

/**
 * Computes a clean horizontal cubic Bézier path between an output socket and an input socket.
 */
export function bezierWirePath(from: Point2D, to: Point2D): string {
  const dx = Math.abs(to.x - from.x)
  const handle = Math.max(48, Math.min(220, dx * 0.55))
  const c1x = from.x + handle
  const c2x = to.x - handle
  return `M ${from.x} ${from.y} C ${c1x} ${from.y}, ${c2x} ${to.y}, ${to.x} ${to.y}`
}

/**
 * Exact cubic Bézier midpoint at t = 0.5 for placing interactive wire-cut badges cleanly on the curve.
 */
export function bezierWireMidpoint(from: Point2D, to: Point2D): Point2D {
  const dx = Math.abs(to.x - from.x)
  const handle = Math.max(48, Math.min(220, dx * 0.55))
  const c1x = from.x + handle
  const c2x = to.x - handle
  return {
    x: 0.125 * from.x + 0.375 * c1x + 0.375 * c2x + 0.125 * to.x,
    y: 0.125 * from.y + 0.375 * from.y + 0.375 * to.y + 0.125 * to.y
  }
}

export function graphContentBounds(nodes: readonly GraphNodeItem[]): Rect2D {
  if (!nodes.length) return { x: 0, y: 0, w: 1200, h: 720 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const n of nodes) {
    const w = measureNodeWidth(n)
    const h = measureNodeHeight(n)
    if (n.x < minX) minX = n.x
    if (n.y < minY) minY = n.y
    if (n.x + w > maxX) maxX = n.x + w
    if (n.y + h > maxY) maxY = n.y + h
  }
  const pad = 160
  return {
    x: minX - pad,
    y: minY - pad,
    w: Math.max(900, maxX - minX + pad * 2),
    h: Math.max(600, maxY - minY + pad * 2)
  }
}

/**
 * Clean left-to-right BFS topological auto-layout for any directed node graph.
 */
export function autoLayoutGraph<T>(
  nodes: readonly GraphNodeItem<T>[],
  edges: readonly GraphEdgeItem[],
  entryNodeId?: string
): Record<string, Point2D> {
  if (!nodes.length) return {}
  const incoming = new Map<string, number>()
  const outgoing = new Map<string, string[]>()
  for (const n of nodes) {
    incoming.set(n.id, 0)
    outgoing.set(n.id, [])
  }
  for (const e of edges) {
    if (!outgoing.has(e.fromNodeId) || !incoming.has(e.toNodeId)) continue
    outgoing.get(e.fromNodeId)!.push(e.toNodeId)
    incoming.set(e.toNodeId, (incoming.get(e.toNodeId) ?? 0) + 1)
  }

  const colOf = new Map<string, number>()
  const queue: string[] = []
  const entry = entryNodeId && incoming.has(entryNodeId) ? entryNodeId : null
  if (entry) {
    colOf.set(entry, 0)
    queue.push(entry)
  }
  for (const n of nodes) {
    if ((incoming.get(n.id) ?? 0) === 0 && !colOf.has(n.id)) {
      colOf.set(n.id, 0)
      queue.push(n.id)
    }
  }
  if (!queue.length) {
    colOf.set(nodes[0].id, 0)
    queue.push(nodes[0].id)
  }

  while (queue.length) {
    const id = queue.shift()!
    const col = colOf.get(id) ?? 0
    for (const next of outgoing.get(id) ?? []) {
      const prev = colOf.get(next)
      if (prev === undefined || (prev <= col && col < nodes.length)) {
        colOf.set(next, col + 1)
        queue.push(next)
      }
    }
  }

  for (const n of nodes) {
    if (!colOf.has(n.id)) colOf.set(n.id, 0)
  }

  const byCol = new Map<number, GraphNodeItem<T>[]>()
  for (const n of nodes) {
    const c = colOf.get(n.id) ?? 0
    const bucket = byCol.get(c) ?? []
    bucket.push(n)
    byCol.set(c, bucket)
  }

  const colGap = 336
  const rowGap = 44
  const positions: Record<string, Point2D> = {}
  const cols = [...byCol.keys()].sort((a, b) => a - b)
  for (const c of cols) {
    const list = byCol.get(c) ?? []
    let yCursor = 80
    for (const n of list) {
      positions[n.id] = { x: 80 + c * colGap, y: yCursor }
      yCursor += measureNodeHeight(n) + rowGap
    }
  }
  return positions
}
