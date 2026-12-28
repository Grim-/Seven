import { formHas, type Point } from '../../shapes'
import { Boundary, area, outlinesWithHoles, shareCorners } from '../cellRings'
import { insidePoint } from '../cellEdits'
import { newCellId, type MapCell } from '../geography'
import { clipPlane } from '../voronoi'
import { chunkArea, chunksTouching, type CellChunking } from './chunks'

/**
 * A cell cut along the chunk lines it crosses, into one piece per part inside each chunk. The largest piece keeps the
 * cell's id (and its site, where the site is inside it); the others get new ids. A cell inside one chunk comes back
 * as it is.
 */
export function cutAtChunkLines(cell: MapCell, chunking: CellChunking): MapCell[] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of cell.outline) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  // A corner exactly on a chunk line belongs to both sides, so the box is pulled in a hair before finding chunks.
  const keys = chunksTouching(chunking, { x: x0 + 1e-9, y: y0 + 1e-9, w: Math.max(0, x1 - x0 - 2e-9), h: Math.max(0, y1 - y0 - 2e-9) })
  if (keys.length === 1) return [cell]
  const pieces = keys.flatMap((key) => {
    const box = chunkArea(chunking, key)
    const right = box.x + chunking.chunkWidth
    const bottom = box.y + chunking.chunkHeight
    const clip = (ring: Point[]) => clipPlane(clipPlane(clipPlane(clipPlane(ring, (p) => box.x - p.x), (p) => p.x - right), (p) => box.y - p.y), (p) => p.y - bottom)
    const boundary = new Boundary()
    for (const ring of shareCorners([cell.outline, ...cell.holes].map(clip).filter((r) => r.length >= 3))) boundary.addRing(ring)
    return outlinesWithHoles(boundary.rings())
  })
  const sized = pieces.map((p) => ({ ...p, size: Math.abs(area(p.outline)) - p.holes.reduce((s, h) => s + Math.abs(area(h)), 0) }))
  const keeper = sized.reduce((best, p) => (p.size > best.size ? p : best), sized[0])
  return sized.map((p) => {
    const site = p === keeper && insideOf(p.outline, p.holes, cell.site) ? cell.site : insidePoint(p.outline, p.holes)
    return { id: p === keeper ? cell.id : newCellId(cell.domain), site, domain: cell.domain, outline: p.outline, holes: p.holes }
  })
}

function insideOf(outline: Point[], holes: Point[][], p: Point): boolean {
  return formHas({ kind: 'outline', points: outline }, p) && !holes.some((h) => formHas({ kind: 'outline', points: h }, p))
}
