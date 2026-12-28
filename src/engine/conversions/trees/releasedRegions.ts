import type { MapCell } from '@shared/game/geography'
import { cleanShapes } from '@shared/maps'
import { boundsCenter, shapeBounds, smallestAt, type Point, type ShapeForm } from '@shared/shapes'
import { isNode, type Node } from './pieceLists'

/** Regions as 1.2.0 stored them on a world's map (outlines drawn anywhere, and seeds the ground nearest them followed), as owners of the map's cells. */

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const centre = (form: ShapeForm): Point => boundsCenter(shapeBounds(form))

function points(raw: unknown): Record<string, Point> {
  if (!isNode(raw)) return {}
  return Object.fromEntries(Object.entries(raw).flatMap(([key, p]) => (isNode(p) && Number.isFinite(p.x) && Number.isFinite(p.y) ? [[key, { x: Number(p.x), y: Number(p.y) }]] : [])))
}

/** Where each region grew from: its own seed, or with none set the middle of its outline, or of its places. */
function seedsOf(row: Node, shapes: Record<string, ShapeForm>, regions: Node, places: Node): Record<string, Point> {
  const known = (key: string) => Object.hasOwn(regions, key)
  const own = Object.fromEntries(Object.entries(points(row.regionSeeds)).filter(([key]) => known(key)))
  if (Object.keys(own).length) return own
  const seeds: Record<string, Point> = Object.fromEntries(Object.entries(shapes).map(([key, form]) => [key, centre(form)]))
  const spawns = points(row.spawns)
  const drawn = cleanShapes(row.shapes)
  const inRegion = new Map<string, Point[]>()
  for (const [place, record] of Object.entries(places)) {
    const region = isNode(record) ? text(record.Region).trim() : ''
    const at = spawns[place] ?? (drawn[place] ? centre(drawn[place]) : null)
    if (!region || !at || seeds[region] || !known(region)) continue
    inRegion.set(region, [...(inRegion.get(region) ?? []), at])
  }
  for (const [region, at] of inRegion) seeds[region] = { x: at.reduce((n, p) => n + p.x, 0) / at.length, y: at.reduce((n, p) => n + p.y, 0) / at.length }
  return seeds
}

export const hasRegions = (row: Node): boolean => [row.regionShapes, row.regionSeeds].some((v) => isNode(v) && Object.keys(v).length > 0)

/**
 * The region of each cell: the smallest outline its middle is in, else the region whose seed is nearest on the same sort
 * of ground, as 1.2.0 worked out where someone stood.
 */
export function regionCells(row: Node, cells: readonly MapCell[], regions: Node, places: Node): Record<string, string> {
  const shapes = Object.fromEntries(Object.entries(cleanShapes(row.regionShapes)).filter(([key]) => Object.hasOwn(regions, key)))
  const nearest = (p: Point, from: readonly { p: Point }[]) => {
    let best = -1
    let away = Infinity
    from.forEach((f, i) => {
      const d = (f.p.x - p.x) ** 2 + (f.p.y - p.y) ** 2
      if (d < away) [best, away] = [i, d]
    })
    return best
  }
  const sites = cells.map((c) => ({ p: c.site }))
  const seeds = Object.entries(seedsOf(row, shapes, regions, places)).map(([region, p]) => ({ region, p, domain: cells[nearest(p, sites)]?.domain }))
  const out: Record<string, string> = {}
  for (const cell of cells) {
    const same = seeds.filter((s) => s.domain === cell.domain)
    const region = smallestAt(shapes, cell.site) ?? same[nearest(cell.site, same)]?.region
    if (region) out[cell.id] = region
  }
  return out
}
