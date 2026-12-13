import type { Point, Size } from '../shapes'

export function clipPlane(poly: Point[], evalSide: (p: Point) => number): Point[] {
  const next: Point[] = []
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i]
    const prev = poly[(i + poly.length - 1) % poly.length]
    const currVal = evalSide(curr)
    const prevVal = evalSide(prev)
    const currIn = currVal <= 0
    const prevIn = prevVal <= 0
    if (currIn !== prevIn) {
      const denom = prevVal - currVal
      if (denom !== 0) {
        const t = prevVal / denom
        next.push({
          x: prev.x + (curr.x - prev.x) * t,
          y: prev.y + (curr.y - prev.y) * t
        })
      }
    }
    if (currIn) next.push(curr)
  }
  return next
}

/** Sutherland–Hodgman clipping against each perpendicular bisector. */
export function voronoiCellPolygon(seedKey: string, seeds: Record<string, Point>, bounds: Size): Point[] {
  const site = seeds[seedKey]
  if (!site) return []
  let poly: Point[] = [
    { x: 0, y: 0 },
    { x: bounds.w, y: 0 },
    { x: bounds.w, y: bounds.h },
    { x: 0, y: bounds.h }
  ]

  for (const [otherKey, other] of Object.entries(seeds)) {
    if (otherKey === seedKey) continue
    const nx = other.x - site.x
    const ny = other.y - site.y
    if (nx === 0 && ny === 0) continue
    const mx = (site.x + other.x) / 2
    const my = (site.y + other.y) / 2
    // Point p is inside the site's half-plane iff (p - m) · (other - site) <= 0
    const evalSide = (p: Point) => (p.x - mx) * nx + (p.y - my) * ny

    poly = clipPlane(poly, evalSide)
    if (poly.length < 3) return []
  }
  return poly
}
