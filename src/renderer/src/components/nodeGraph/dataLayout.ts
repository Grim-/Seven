import type { Point2D } from '../canvasEditor'
import { inputPortPoint, measureNodeHeight, measureNodeWidth, outputPortPoint, wireSamples } from './layout'
import type { GraphEdgeItem, GraphNodeItem } from './types'

const ORIGIN = 80
const COLUMN_GAP = 120
/** Space between two nodes of a column. */
const ROW_GAP = 40
/** Height a wire passing through a column reserves there, and the gaps around it. */
const LANE = 14
const LANE_GAP = 8
/** Width of a column that only wires pass through. */
const LANE_COLUMN_WIDTH = 40
const SWEEPS = 16

/** One thing placed in a column: a node, or a lane a wire passes through on its way to a later column. */
interface Slot {
  id: string
  layer: number
  height: number
  width: number
  real: boolean
}

/** A wire between two slots of neighbouring columns, with where it leaves and arrives (from each slot's top). */
interface Segment {
  from: string
  to: string
  fromY: number
  toY: number
}

const mean = (list: number[]) => list.reduce((s, v) => s + v, 0) / list.length

/** Nodes in an order where every wire runs forward, except the fewest needed to break loops. */
function flowOrder(ids: string[], links: readonly GraphEdgeItem[]): string[] {
  const remaining = new Map(ids.map((id) => [id, 0]))
  for (const e of links) remaining.set(e.toNodeId, (remaining.get(e.toNodeId) ?? 0) + 1)
  const order: string[] = []
  const placed = new Set<string>()
  const ready = ids.filter((id) => remaining.get(id) === 0)
  while (order.length < ids.length) {
    if (!ready.length) ready.push(ids.filter((id) => !placed.has(id)).sort((a, b) => (remaining.get(a) ?? 0) - (remaining.get(b) ?? 0))[0])
    const id = ready.shift() as string
    if (placed.has(id)) continue
    placed.add(id)
    order.push(id)
    for (const e of links) {
      if (e.fromNodeId !== id || placed.has(e.toNodeId)) continue
      const left = (remaining.get(e.toNodeId) ?? 0) - 1
      remaining.set(e.toNodeId, left)
      if (left === 0) ready.push(e.toNodeId)
    }
  }
  return order
}

/**
 * The positions closest to `targets` (weighted, least squares) that keep every slot below the one before
 * it by `minStep[i]` (pool adjacent violators: the exact answer, in one pass).
 */
function closestInOrder(targets: number[], weights: number[], minStep: number[]): number[] {
  const offset: number[] = []
  targets.forEach((_, i) => offset.push(i ? offset[i - 1] + minStep[i] : 0))
  const blocks: { sum: number; weight: number; count: number }[] = []
  targets.forEach((t, i) => {
    const w = Math.max(weights[i], 1e-3)
    blocks.push({ sum: (t - offset[i]) * w, weight: w, count: 1 })
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]
      const a = blocks[blocks.length - 2]
      if (a.sum / a.weight <= b.sum / b.weight) break
      blocks.splice(-2, 2, { sum: a.sum + b.sum, weight: a.weight + b.weight, count: a.count + b.count })
    }
  })
  const out: number[] = []
  for (const b of blocks) for (let k = 0; k < b.count; k++) out.push(b.sum / b.weight + offset[out.length])
  return out
}

/**
 * Auto Layout for graphs whose values flow into results (map graphs). A layered drawing:
 *  - Columns: every node sits one column before the nearest node it feeds, so a value sits beside what
 *    uses it, however deep that is, and never back by the graph's start.
 *  - A wire that skips columns reserves a lane in each column it crosses, so no node sits on it.
 *  - Each column is ordered (port by port, sweeping both ways, keeping the best) to cross as few wires as possible.
 *  - Heights: each node's output level with the input it feeds (the lowest-numbered when it feeds several),
 *    lanes straight, as close as the column's order and spacing allow; results level with what feeds them.
 */
export function layoutDataFlow(nodes: readonly GraphNodeItem[], edges: readonly GraphEdgeItem[]): Record<string, Point2D> {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const links = edges.filter((e) => byId.has(e.fromNodeId) && byId.has(e.toNodeId) && e.fromNodeId !== e.toNodeId)
  const order = flowOrder(
    nodes.map((n) => n.id),
    links
  )
  const index = new Map(order.map((id, i) => [id, i]))
  const forward = links.filter((e) => (index.get(e.fromNodeId) ?? 0) < (index.get(e.toNodeId) ?? 0))

  // Columns: after everything feeding a node, then as far right as what it feeds allows.
  const layer = new Map<string, number>()
  for (const id of order) layer.set(id, Math.max(0, ...forward.filter((e) => e.toNodeId === id).map((e) => (layer.get(e.fromNodeId) ?? 0) + 1)))
  for (const id of [...order].reverse()) {
    const next = forward.filter((e) => e.fromNodeId === id).map((e) => layer.get(e.toNodeId) ?? 0)
    if (next.length) layer.set(id, Math.min(...next) - 1)
  }

  // Slots and segments: a wire skipping columns becomes a chain of lanes.
  const slots = new Map<string, Slot>()
  for (const n of nodes) slots.set(n.id, { id: n.id, layer: layer.get(n.id) ?? 0, height: measureNodeHeight(n), width: measureNodeWidth(n), real: true })
  const segments: Segment[] = []
  /** How many columns the wire a segment starts spans (its first segment only). */
  const wireReach = new Map<Segment, number>()
  /** Each wire that skips columns, with its lanes in column order. */
  const longWires: { edge: GraphEdgeItem; lanes: string[] }[] = []
  forward.forEach((e, k) => {
    const from = byId.get(e.fromNodeId) as GraphNodeItem
    const to = byId.get(e.toNodeId) as GraphNodeItem
    let prev = e.fromNodeId
    let prevY = outputPortPoint({ ...from, x: 0, y: 0 }, e.fromPort).y
    const lanes: string[] = []
    const first = segments.length
    for (let l = (layer.get(e.fromNodeId) ?? 0) + 1; l < (layer.get(e.toNodeId) ?? 0); l++) {
      const id = `lane:${k}:${l}`
      lanes.push(id)
      slots.set(id, { id, layer: l, height: LANE, width: 0, real: false })
      segments.push({ from: prev, to: id, fromY: prevY, toY: LANE / 2 })
      prev = id
      prevY = LANE / 2
    }
    segments.push({ from: prev, to: e.toNodeId, fromY: prevY, toY: inputPortPoint({ ...to, x: 0, y: 0 }, undefined, e.toPort).y })
    wireReach.set(segments[first], lanes.length + 1)
    if (lanes.length) longWires.push({ edge: e, lanes })
  })
  const outs = new Map<string, Segment[]>([...slots.keys()].map((id) => [id, []]))
  const ins = new Map<string, Segment[]>([...slots.keys()].map((id) => [id, []]))
  for (const s of segments) {
    outs.get(s.from)?.push(s)
    ins.get(s.to)?.push(s)
  }
  const layerCount = Math.max(0, ...[...slots.values()].map((s) => s.layer)) + 1
  const layers: string[][] = Array.from({ length: layerCount }, () => [])
  for (const id of [...order, ...[...slots.keys()].filter((id) => !byId.has(id))]) layers[(slots.get(id) as Slot).layer].push(id)

  // Order within columns: where each port sits, as a fraction past its slot's place in the column.
  const rank = new Map<string, number>()
  const reRank = (col: string[]) => col.forEach((id, i) => rank.set(id, i))
  layers.forEach(reRank)
  const at = (id: string, y: number) => (rank.get(id) ?? 0) + Math.min(0.99, y / Math.max(1, (slots.get(id) as Slot).height))
  const crossingsAfter = (l: number) => {
    const segs = (layers[l] ?? []).flatMap((id) => outs.get(id) ?? []).map((s) => [at(s.from, s.fromY), at(s.to, s.toY)])
    let count = 0
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if ((segs[i][0] - segs[j][0]) * (segs[i][1] - segs[j][1]) < 0) count++
    return count
  }
  const crossings = () => layers.reduce((sum, _, l) => sum + crossingsAfter(l), 0)
  const sortLayer = (l: number, by: 'outs' | 'ins') => {
    const key = new Map(
      layers[l].map((id) => {
        const segs = (by === 'outs' ? outs : ins).get(id) ?? []
        return [id, segs.length ? mean(segs.map((s) => (by === 'outs' ? at(s.to, s.toY) : at(s.from, s.fromY)))) : (rank.get(id) ?? 0)]
      })
    )
    layers[l].sort((a, b) => (key.get(a) ?? 0) - (key.get(b) ?? 0))
    reRank(layers[l])
  }
  // Swap neighbours while that crosses fewer wires on either side.
  const transpose = () => {
    for (let pass = 0, better = true; better && pass < 8; pass++) {
      better = false
      layers.forEach((col, l) => {
        for (let i = 0; i + 1 < col.length; i++) {
          const before = crossingsAfter(l) + (l ? crossingsAfter(l - 1) : 0)
          ;[col[i], col[i + 1]] = [col[i + 1], col[i]]
          reRank(col)
          if (crossingsAfter(l) + (l ? crossingsAfter(l - 1) : 0) < before) better = true
          else {
            ;[col[i], col[i + 1]] = [col[i + 1], col[i]]
            reRank(col)
          }
        }
      })
    }
  }
  let best = layers.map((col) => [...col])
  let fewest = crossings()
  for (let sweep = 0; sweep < SWEEPS && fewest > 0; sweep++) {
    if (sweep % 2 === 0) for (let l = layerCount - 2; l >= 0; l--) sortLayer(l, 'outs')
    else for (let l = 1; l < layerCount; l++) sortLayer(l, 'ins')
    transpose()
    const count = crossings()
    if (count < fewest) {
      fewest = count
      best = layers.map((col) => [...col])
    }
  }
  best.forEach((col, l) => {
    layers[l] = col
    reRank(col)
  })

  // Columns as wide as their widest node; a column only wires cross stays narrow.
  const colX: number[] = []
  const colWidth: number[] = []
  let x = ORIGIN
  for (const col of layers) {
    const widths = col.map((id) => (slots.get(id) as Slot).width).filter((w) => w > 0)
    colX.push(x)
    colWidth.push(widths.length ? Math.max(...widths) : LANE_COLUMN_WIDTH)
    x += colWidth[colWidth.length - 1] + COLUMN_GAP
  }

  // Heights: right to left, each slot's output level with the input it feeds; then results level with what feeds them.
  // A lane, once its wire's ends are placed, is the band the drawn wire really crosses its column in.
  const y = new Map<string, number>()
  const band = new Map<string, { top: number; height: number }>()
  const laneTarget = (id: string) => {
    const b = band.get(id)
    return b ? { y: b.top, weight: 50 } : null
  }
  const gapBetween = (a: Slot, b: Slot) => (a.real && b.real ? ROW_GAP : LANE_GAP)
  const place = (col: string[], target: (id: string) => { y: number; weight: number }) => {
    const wanted = col.map(target)
    const step = col.map((id, i) => {
      if (!i) return 0
      const prev = slots.get(col[i - 1]) as Slot
      return prev.height + gapBetween(prev, slots.get(id) as Slot)
    })
    closestInOrder(
      wanted.map((w) => w.y),
      wanted.map((w) => w.weight),
      step
    ).forEach((v, i) => y.set(col[i], v))
  }
  const feedsTarget = (id: string) => {
    const lane = laneTarget(id)
    if (lane) return lane
    const all = (outs.get(id) ?? []).filter((s) => y.has(s.to))
    if (!all.length) return { y: 0, weight: 0 }
    // A wire to the next column only crosses the gap and may bend; one that skips columns crosses them and
    // must stay level, so the longest wire a node starts decides its height.
    const reach = (s: Segment) => wireReach.get(s) ?? 0
    const longest = Math.max(...all.map(reach))
    const segs = all.filter((s) => reach(s) === longest)
    return { y: Math.min(...segs.map((s) => (y.get(s.to) as number) + s.toY - s.fromY)), weight: (slots.get(id) as Slot).real ? all.length : 4 }
  }
  const fedTarget = (id: string) => {
    const lane = laneTarget(id)
    if (lane) return lane
    if (outs.get(id)?.length) return { y: y.get(id) as number, weight: 8 }
    const segs = ins.get(id) ?? []
    return segs.length ? { y: mean(segs.map((s) => (y.get(s.from) as number) + s.fromY - s.toY)), weight: 1 } : { y: y.get(id) as number, weight: 0 }
  }
  /** Where the drawn wire (`bezierWirePath`) runs across each column it skips: its lanes become those bands. */
  const traceWires = () => {
    for (const { edge, lanes } of longWires) {
      const from = byId.get(edge.fromNodeId) as GraphNodeItem
      const to = byId.get(edge.toNodeId) as GraphNodeItem
      const a = outputPortPoint({ ...from, x: colX[layer.get(from.id) ?? 0], y: y.get(from.id) as number }, edge.fromPort)
      const b = inputPortPoint({ ...to, x: colX[layer.get(to.id) ?? 0], y: y.get(to.id) as number }, undefined, edge.toPort)
      const points = wireSamples(a, b, 96)
      for (const id of lanes) {
        const l = (slots.get(id) as Slot).layer
        const ys = points.filter((p) => p.x >= colX[l] && p.x <= colX[l] + colWidth[l]).map((p) => p.y)
        if (!ys.length) continue
        const top = Math.min(...ys) - LANE / 2
        const height = Math.max(...ys) - Math.min(...ys) + LANE
        band.set(id, { top, height })
        ;(slots.get(id) as Slot).height = height
      }
    }
  }
  for (let l = layerCount - 1; l >= 0; l--) place(layers[l], feedsTarget)
  for (let l = 1; l < layerCount; l++) place(layers[l], fedTarget)
  // Then only nudge nodes out of the bands their columns' wires really cross in, staying as near as they can.
  for (let round = 0; round < 3 && longWires.length; round++) {
    traceWires()
    for (const col of layers) place(col, (id) => laneTarget(id) ?? { y: y.get(id) as number, weight: 8 })
  }

  const top = Math.min(...nodes.map((n) => y.get(n.id) ?? 0))
  return Object.fromEntries(nodes.map((n) => [n.id, { x: colX[layer.get(n.id) ?? 0], y: Math.round((y.get(n.id) ?? 0) - top + ORIGIN) }]))
}
