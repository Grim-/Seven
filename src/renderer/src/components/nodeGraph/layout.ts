import type { Point2D, Rect2D } from '../canvasEditor'
import { layoutDataFlow } from './dataLayout'
import { graphLayoutRegistry, registerGraphLayout } from './layoutRegistry'
import { layoutVfxFlow } from './vfxLayout'
import type { GraphEdgeItem, GraphNodeItem, GraphPort } from './types'

export const DEFAULT_NODE_WIDTH = 256
export const NODE_HEADER_HEIGHT = 36
export const NODE_BODY_BASE_HEIGHT = 54
export const NODE_PORT_ROW_HEIGHT = 28

export function measureBodyHeight(node: GraphNodeItem): number {
  return node.bodyHeight !== undefined ? Math.max(0, node.bodyHeight) : NODE_BODY_BASE_HEIGHT
}

export function measureFooterHeight(node: GraphNodeItem): number {
  return node.footerHeight !== undefined ? Math.max(0, node.footerHeight) : 0
}

/** One row of a node's left column. */
export type GraphInputRow =
  | { kind: 'port'; port: GraphPort }
  | { kind: 'section'; label: string }
  | { kind: 'add' }
  | { kind: 'fold' }
  /** Nothing on the left: the row is an output's. */
  | { kind: 'blank' }

/** One row of a node's right column (including inline draggable step rows beneath `ordered` output ports). */
export type GraphOutputRow =
  | { kind: 'port'; port: GraphPort }
  | { kind: 'step'; port: GraphPort; edge: GraphEdgeItem; stepIndex: number; stepCount: number }
  | { kind: 'addOutput' }

/**
 * A node's left column, top to bottom: its inputs above `foldAt`, the add-input row, the fold row,
 * then the rest of its inputs — each group (`GraphPort.section`) under its own heading row.
 * A fold row with tabs has its line to itself, so it comes below every output row (`edges` for the step rows among them).
 */
export function inputRows(node: GraphNodeItem, edges?: readonly GraphEdgeItem[]): GraphInputRow[] {
  const inputs = node.inputs ?? []
  const split = node.foldLabel ? Math.min(inputs.length, node.foldAt ?? inputs.length) : inputs.length
  const withSections = (ports: GraphPort[]): GraphInputRow[] => {
    let section: string | undefined
    return ports.flatMap<GraphInputRow>((port) => {
      const head: GraphInputRow[] = port.section && port.section !== section ? [{ kind: 'section', label: port.section }] : []
      section = port.section
      return [...head, { kind: 'port', port }]
    })
  }
  const above: GraphInputRow[] = [...withSections(inputs.slice(0, split)), ...(node.addInputLabel ? [{ kind: 'add' } as const] : [])]
  const outputs = node.foldLabel && node.foldTabs?.length ? portAndStepRows(node, edges).length : 0
  return [
    ...above,
    ...Array.from({ length: Math.max(0, outputs - above.length) }, () => ({ kind: 'blank' }) as const),
    ...(node.foldLabel ? [{ kind: 'fold' } as const] : []),
    ...withSections(inputs.slice(split))
  ]
}

/**
 * A node's right column, top to bottom: each output port, followed immediately by its ordered step rows
 * when `port.ordered` is true, and finally the optional dynamic `addOutputLabel` row.
 */
export function outputRows(node: GraphNodeItem, edges?: readonly GraphEdgeItem[]): GraphOutputRow[] {
  const rows: GraphOutputRow[] = []
  for (const port of node.outputs) {
    rows.push({ kind: 'port', port })
    if (port.ordered && edges?.length) {
      const steps = edges.filter((e) => e.fromNodeId === node.id && e.fromPort === port.id)
      steps.forEach((edge, stepIndex) => {
        rows.push({ kind: 'step', port, edge, stepIndex, stepCount: steps.length })
      })
    }
  }
  if (node.addOutputLabel) rows.push({ kind: 'addOutput' })
  return rows
}

/** The right column's rows beside the inputs: all but the add-output row, which goes under everything. */
export const portAndStepRows = (node: GraphNodeItem, edges?: readonly GraphEdgeItem[]): GraphOutputRow[] => outputRows(node, edges).filter((r) => r.kind !== 'addOutput')

/** Centre Y (from the node's top) of row `idx` of the port rows. */
export function portRowCenter(node: GraphNodeItem, idx: number): number {
  return NODE_HEADER_HEIGHT + measureBodyHeight(node) + 5 + idx * NODE_PORT_ROW_HEIGHT + Math.round(NODE_PORT_ROW_HEIGHT / 2)
}

export function measureNodeHeight(node: GraphNodeItem, edges?: readonly GraphEdgeItem[]): number {
  if (node.collapsed) return NODE_HEADER_HEIGHT
  if (node.height && node.height > 0) return node.height
  const inRows = inputRows(node, edges).length
  const outRowsWithoutAdd = portAndStepRows(node, edges).length
  const extraAddRow = node.addOutputLabel ? 1 : 0
  const ports = Math.max(1, Math.max(inRows, outRowsWithoutAdd) + extraAddRow)
  return NODE_HEADER_HEIGHT + measureBodyHeight(node) + ports * NODE_PORT_ROW_HEIGHT + 10 + measureFooterHeight(node)
}

export function measureNodeWidth(node: GraphNodeItem): number {
  return node.width && node.width > 0 ? node.width : DEFAULT_NODE_WIDTH
}

export function inputPortPoint(
  node: GraphNodeItem,
  offset: Point2D = { x: 0, y: 0 },
  portId?: string,
  edges?: readonly GraphEdgeItem[]
): Point2D {
  const wireable = node.inputs?.filter((p) => p.wireable !== false) ?? []
  if (wireable.length > 0 && !node.collapsed && (!node.headerInput || portId)) {
    const rows = inputRows(node, edges)
    const wanted = portId ?? wireable[0].id
    const rawIdx = rows.findIndex((r) => r.kind === 'port' && r.port.id === wanted)
    const idx = rawIdx >= 0 ? rawIdx : rows.findIndex((r) => r.kind === 'port' && r.port.wireable !== false)
    return { x: node.x + offset.x, y: node.y + offset.y + portRowCenter(node, Math.max(0, idx)) }
  }
  return {
    x: node.x + offset.x,
    y: node.y + offset.y + Math.round(NODE_HEADER_HEIGHT / 2)
  }
}

/** Target id of a wire dropped on a node's fold row (`GraphNodeItem.foldLabel`) rather than on a port. */
export const FOLD_DROP_PORT = '$fold'

/** Centre of a node's fold row. */
export function foldRowPoint(node: GraphNodeItem, offset: Point2D = { x: 0, y: 0 }, edges?: readonly GraphEdgeItem[]): Point2D {
  if (node.collapsed) return inputPortPoint(node, offset)
  const idx = Math.max(0, inputRows(node, edges).findIndex((r) => r.kind === 'fold'))
  return { x: node.x + offset.x, y: node.y + offset.y + portRowCenter(node, idx) }
}

export function outputPortPoint(
  node: GraphNodeItem,
  portId: string,
  offset: Point2D = { x: 0, y: 0 },
  edges?: readonly GraphEdgeItem[]
): Point2D {
  const rows = outputRows(node, edges)
  const idx = Math.max(0, rows.findIndex((r) => r.kind === 'port' && r.port.id === portId))
  const w = measureNodeWidth(node)
  if (node.collapsed) return { x: node.x + offset.x + w, y: node.y + offset.y + Math.round(NODE_HEADER_HEIGHT / 2) }
  return {
    x: node.x + offset.x + w,
    y: node.y + offset.y + portRowCenter(node, idx)
  }
}

/**
 * Exact right-edge wire anchor for a specific outgoing `edge`:
 * - On an `ordered` port, anchors directly at that edge's own step row (`1`, `2`, `3`…) so wires never overlap.
 * - On a regular port, anchors at the output port's socket.
 */
export function outputEdgePoint(
  node: GraphNodeItem,
  edge: GraphEdgeItem,
  edges: readonly GraphEdgeItem[],
  offset: Point2D = { x: 0, y: 0 }
): Point2D {
  const w = measureNodeWidth(node)
  if (node.collapsed) return { x: node.x + offset.x + w, y: node.y + offset.y + Math.round(NODE_HEADER_HEIGHT / 2) }
  const rows = outputRows(node, edges)
  const stepIdx = rows.findIndex((r) => r.kind === 'step' && r.edge.id === edge.id)
  if (stepIdx >= 0) {
    return { x: node.x + offset.x + w, y: node.y + offset.y + portRowCenter(node, stepIdx) }
  }
  return outputPortPoint(node, edge.fromPort, offset, edges)
}

export function addOutputPortPoint(
  node: GraphNodeItem,
  offset: Point2D = { x: 0, y: 0 },
  edges?: readonly GraphEdgeItem[]
): Point2D {
  const inCount = inputRows(node, edges).length
  const outCount = portAndStepRows(node, edges).length
  const idx = Math.max(inCount, outCount)
  const w = measureNodeWidth(node)
  if (node.collapsed) return { x: node.x + offset.x + w, y: node.y + offset.y + Math.round(NODE_HEADER_HEIGHT / 2) }
  return {
    x: node.x + offset.x + w,
    y: node.y + offset.y + portRowCenter(node, idx)
  }
}

/**
 * Computes a clean horizontal cubic Bézier path between an output socket and an input socket.
 */
export function bezierWirePath(from: Point2D, to: Point2D): string {
  const [, c1, c2] = wireControls(from, to)
  return `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`
}

/** The four control points of the wire drawn from an output socket to an input socket. */
function wireControls(from: Point2D, to: Point2D): [Point2D, Point2D, Point2D, Point2D] {
  const handle = Math.max(48, Math.min(220, Math.abs(to.x - from.x) * 0.55))
  return [from, { x: from.x + handle, y: from.y }, { x: to.x - handle, y: to.y }, to]
}

/** The point at `t` (0..1) along the drawn wire. */
export function wirePointAt(from: Point2D, to: Point2D, t: number): Point2D {
  const [p0, p1, p2, p3] = wireControls(from, to)
  const u = 1 - t
  const at = (k: 'x' | 'y') => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]
  return { x: at('x'), y: at('y') }
}

/** `count + 1` evenly spaced points along the drawn wire, end to end. */
export const wireSamples = (from: Point2D, to: Point2D, count: number): Point2D[] => Array.from({ length: count + 1 }, (_, k) => wirePointAt(from, to, k / count))

/**
 * Exact cubic Bézier midpoint at t = 0.5 for placing interactive wire-cut badges cleanly on the curve.
 */
export const bezierWireMidpoint = (from: Point2D, to: Point2D): Point2D => wirePointAt(from, to, 0.5)

const segmentDistance = (a: Point2D, b: Point2D, p: Point2D): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const along = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - along * dx, p.y - a.y - along * dy)
}

/** How far a point is from the drawn wire; Infinity when it is more than `reach` from it. */
export function wireDistance(from: Point2D, to: Point2D, p: Point2D, reach: number): number {
  // The curve never leaves the box around its control points.
  const [xs, ys] = [wireControls(from, to).map((c) => c.x), wireControls(from, to).map((c) => c.y)]
  if (p.x < Math.min(...xs) - reach || p.x > Math.max(...xs) + reach || p.y < Math.min(...ys) - reach || p.y > Math.max(...ys) + reach) return Infinity
  const points = wireSamples(from, to, 24)
  const nearest = Math.min(...points.slice(1).map((b, i) => segmentDistance(points[i], b, p)))
  return nearest <= reach ? nearest : Infinity
}

export function graphContentBounds(nodes: readonly GraphNodeItem[], edges?: readonly GraphEdgeItem[]): Rect2D {
  if (!nodes.length) return { x: 0, y: 0, w: 1200, h: 720 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const n of nodes) {
    const w = measureNodeWidth(n)
    const h = measureNodeHeight(n, edges)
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
 * How Auto Layout reads a graph. `control`: things happen from the entry node onward (storyboards);
 * nodes sit beside what runs before them. `data`: values flow into results (map graphs): see
 * `layoutDataFlow`.
 */
/** Open layout strategy ID resolved through `graphLayoutRegistry` (built-ins: `'control'`, `'data'`, `'vfx'`). */
export type GraphLayoutFlow = 'control' | 'data' | 'vfx' | (string & {})

function layoutControlFlow<T>(
  nodes: readonly GraphNodeItem<T>[],
  edges: readonly GraphEdgeItem[],
  entryNodeId?: string
): Record<string, Point2D> {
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

  // Columns: each node one past its furthest upstream node (longest path), taken in topological order.
  const colOf = new Map<string, number>()
  const remaining = new Map(incoming)
  const order: string[] = []
  const ready = nodes.filter((n) => (incoming.get(n.id) ?? 0) === 0).map((n) => n.id)
  if (entryNodeId && ready.includes(entryNodeId)) ready.unshift(...ready.splice(ready.indexOf(entryNodeId), 1))
  while (order.length < nodes.length) {
    // A cycle leaves nothing ready: break it at the unplaced node with the fewest unplaced inputs.
    if (!ready.length) {
      const stuck = nodes.filter((n) => !order.includes(n.id)).sort((a, b) => (remaining.get(a.id) ?? 0) - (remaining.get(b.id) ?? 0))[0]
      ready.push(stuck.id)
    }
    const id = ready.shift()!
    if (order.includes(id)) continue
    order.push(id)
    if (!colOf.has(id)) colOf.set(id, 0)
    for (const next of outgoing.get(id) ?? []) {
      if (order.includes(next)) continue
      colOf.set(next, Math.max(colOf.get(next) ?? 0, (colOf.get(id) ?? 0) + 1))
      const left = (remaining.get(next) ?? 0) - 1
      remaining.set(next, left)
      if (left === 0) ready.push(next)
    }
  }

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const colCount = Math.max(...order.map((id) => colOf.get(id) ?? 0)) + 1
  const columns: string[][] = Array.from({ length: colCount }, () => [])
  for (const id of order) columns[colOf.get(id) ?? 0].push(id)

  const parents = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  const children = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  for (const e of edges) {
    if (!byId.has(e.fromNodeId) || !byId.has(e.toNodeId) || e.fromNodeId === e.toNodeId) continue
    parents.get(e.toNodeId)!.push(e.fromNodeId)
    children.get(e.fromNodeId)!.push(e.toNodeId)
  }

  // Record fixed step index for direct targets of `ordered` ports so Auto Layout never scrambles step order
  const orderedStepRank = new Map<string, { parentId: string; stepIndex: number }>()
  for (const n of nodes) {
    for (const port of n.outputs) {
      if (!port.ordered) continue
      const steps = edges.filter((e) => e.fromNodeId === n.id && e.fromPort === port.id)
      steps.forEach((e, idx) => {
        if (!orderedStepRank.has(e.toNodeId)) {
          orderedStepRank.set(e.toNodeId, { parentId: n.id, stepIndex: idx })
        }
      })
    }
  }

  // Order within columns by the mean place of linked nodes (down, then up, a few sweeps) to keep wires from crossing.
  const rank = new Map<string, number>()
  const reRank = (col: string[]) => col.forEach((id, i) => rank.set(id, i))
  columns.forEach(reRank)
  const sortBy = (col: string[], links: Map<string, string[]>) => {
    const key = (id: string) => {
      const linked = (links.get(id) ?? []).map((l) => rank.get(l)).filter((r): r is number => r !== undefined)
      return linked.length ? linked.reduce((s, r) => s + r, 0) / linked.length : (rank.get(id) ?? 0)
    }
    col.sort((a, b) => {
      const oa = orderedStepRank.get(a)
      const ob = orderedStepRank.get(b)
      if (oa && ob && oa.parentId === ob.parentId) return oa.stepIndex - ob.stepIndex
      return key(a) - key(b)
    })
    reRank(col)
  }
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let c = 1; c < colCount; c++) sortBy(columns[c], parents)
    for (let c = colCount - 2; c >= 0; c--) sortBy(columns[c], children)
  }

  // X: each column as wide as its widest node, then a gap wide enough for wires to read.
  const colGap = 120
  const rowGap = 48
  const origin = 80
  const colX: number[] = []
  let x = origin
  for (const col of columns) {
    colX.push(x)
    x += Math.max(...col.map((id) => measureNodeWidth(byId.get(id)!))) + colGap
  }

  // Y: each node centred on its parents where room allows, never overlapping the one above it.
  const positions: Record<string, Point2D> = {}
  const centerY = (id: string) => positions[id].y + measureNodeHeight(byId.get(id)!, edges) / 2
  columns.forEach((col, c) => {
    let cursor = origin
    for (const id of col) {
      const h = measureNodeHeight(byId.get(id)!, edges)
      const placed = (parents.get(id) ?? []).filter((p) => positions[p])
      const wanted = placed.length ? placed.reduce((s, p) => s + centerY(p), 0) / placed.length - h / 2 : cursor
      positions[id] = { x: colX[c], y: Math.round(Math.max(cursor, wanted)) }
      cursor = positions[id].y + h + rowGap
    }
  })
  return positions
}

registerGraphLayout(
  {
    id: 'control',
    label: 'Control Flow',
    description: 'Left-to-right topological layout for sequential control graphs (Storyboards)',
    layout: layoutControlFlow
  },
  'builtin'
)

registerGraphLayout(
  {
    id: 'data',
    label: 'Data Flow',
    description: 'Left-to-right data-flow layout for procedural graphs (Map Generator)',
    layout: (nodes, edges) => layoutDataFlow(nodes, edges)
  },
  'builtin'
)

registerGraphLayout(
  {
    id: 'vfx',
    label: 'VFX Tracks',
    description: 'Horizontal row of parallel VFX tracks with upstream feeders placed directly before the first node they feed',
    layout: layoutVfxFlow
  },
  'builtin'
)

/** Dispatches auto-layout through `graphLayoutRegistry` with zero kind branching. */
export function autoLayoutGraph<T>(
  nodes: readonly GraphNodeItem<T>[],
  edges: readonly GraphEdgeItem[],
  entryNodeId?: string,
  flow: GraphLayoutFlow = 'control'
): Record<string, Point2D> {
  if (!nodes.length) return {}
  const strategy = graphLayoutRegistry.get(flow) ?? graphLayoutRegistry.get('control')
  return strategy ? strategy.layout(nodes, edges, entryNodeId) : {}
}
