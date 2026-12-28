import { formHas, type Point } from '../shapes'

export function cross(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

/** Twice the signed area: positive for an outline, negative for a hole. */
export function area(ring: Point[]): number {
  return ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length]
    return sum + p.x * q.y - p.y * q.x
  }, 0)
}

// Quantize shared intersections before cancelling interior edges.
export const snap = (n: number) => Math.round(n * 1e7) / 1e7
export const vertex = (p: Point) => p.x + ',' + p.y

/** Joins rings by cancelling every edge that meets the same edge running the other way, leaving only the outside borders. */
export class Boundary {
  private edges = new Map<string, Map<string, Point>>()

  /** Adds an outline; rings with no area or running the wrong way are ignored. */
  add(poly: Point[]): void {
    const ring = poly.map(p => ({ x: snap(p.x), y: snap(p.y) }))
    if (ring.length < 3 || area(ring) <= 0) return
    this.addEdges(ring)
  }

  /** Adds a ring the way it runs: an outline adds area, a hole takes it away. */
  addRing(poly: Point[]): void {
    const ring = poly.map(p => ({ x: snap(p.x), y: snap(p.y) }))
    if (ring.length < 3 || area(ring) === 0) return
    this.addEdges(ring)
  }

  private addEdges(ring: Point[]): void {
    for (const [i, p] of ring.entries()) {
      const q = ring[(i + 1) % ring.length]
      const a = vertex(p)
      const b = vertex(q)
      if (a === b || this.edges.get(b)?.delete(a)) continue
      let edges = this.edges.get(a)
      if (!edges) this.edges.set(a, edges = new Map())
      edges.set(b, q)
    }
  }

  // Turn right at diagonal contacts so islands sharing just a corner stay separate.
  rings(): Point[][] {
    const rings: Point[][] = []
    for (const [start, outgoing] of this.edges) {
      while (outgoing.size) {
        const first = outgoing.values().next().value!
        outgoing.delete(vertex(first))
        const path = [first]
        let p = first
        let prev = start.split(',').map(Number)
        while (vertex(p) !== start) {
          const edges = this.edges.get(vertex(p))
          if (!edges?.size) throw new Error('Open subdivision boundary at ' + vertex(p))
          const dx = p.x - prev[0]
          const dy = p.y - prev[1]
          let turn = -Infinity
          let next = p
          for (const q of edges.values()) {
            const angle = Math.atan2(dx * (q.y - p.y) - dy * (q.x - p.x), dx * (q.x - p.x) + dy * (q.y - p.y))
            if (angle > turn) {
              turn = angle
              next = q
            }
          }
          edges.delete(vertex(next))
          path.push(next)
          prev = [p.x, p.y]
          p = next
        }
        const ring = path.filter((q, i) => cross(path[(i + path.length - 1) % path.length], q, path[(i + 1) % path.length]) !== 0)
        if (ring.length >= 3) rings.push(ring)
      }
    }
    return rings
  }
}

/** The ring started at its top-left point, so the same ring always reads the same. */
export function canonical(ring: Point[]): Point[] {
  let start = 0
  for (const [i, p] of ring.entries()) {
    if (p.y < ring[start].y || (p.y === ring[start].y && p.x < ring[start].x)) start = i
  }
  return ring.slice(start).concat(ring.slice(0, start))
}

/** Each outline with the holes that sit inside it. */
export function outlinesWithHoles(rings: Point[][]): { outline: Point[]; holes: Point[][] }[] {
  const all = rings.map(canonical)
  const inner = all.filter(r => area(r) < 0).sort((a, b) => a[0].y - b[0].y || a[0].x - b[0].x)
  return all.filter(r => area(r) > 0).map(outline => ({ outline, holes: inner.filter(h => formHas({ kind: 'outline', points: outline }, h[0])) }))
}

/**
 * The rings with a corner added wherever another ring's corner lies on one of their edges, so borders that touch
 * share exactly the same corners and cancel cleanly when joined.
 */
export function shareCorners(rings: Point[][]): Point[][] {
  const corners = new Map<string, Point>()
  for (const ring of rings) for (const p of ring) corners.set(vertex({ x: snap(p.x), y: snap(p.y) }), { x: snap(p.x), y: snap(p.y) })
  const points = [...corners.values()]
  return rings.map(ring => ring.flatMap((raw, i) => {
    const p = { x: snap(raw.x), y: snap(raw.y) }
    const nextRaw = ring[(i + 1) % ring.length]
    const q = { x: snap(nextRaw.x), y: snap(nextRaw.y) }
    const dx = q.x - p.x
    const dy = q.y - p.y
    const length = dx * dx + dy * dy
    if (!length) return [p]
    const on = points
      .map(r => ({ r, t: ((r.x - p.x) * dx + (r.y - p.y) * dy) / length }))
      .filter(({ r, t }) => t > 1e-9 && t < 1 - 1e-9 && Math.abs(cross(p, q, r)) <= 1e-6 * Math.sqrt(length))
      .sort((a, b) => a.t - b.t)
    return [p, ...on.map(({ r }) => r)]
  }))
}
