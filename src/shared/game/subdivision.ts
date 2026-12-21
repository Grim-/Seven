import { mapArea, type MapData, type MapLayer } from '../maps'
import { formHas, type Point, type Size } from '../shapes'
import type { MapCell, MapSubdivision } from './geography'
import { classifyMapTerrain, type TerrainDomain } from './mapTerrain'
import { clipPlane, voronoiCellPolygon } from './voronoi'

// Object placement may extend the scrollable canvas without changing the terrain.
export function subdivisionSize(map: MapData): Size {
  const terrain = (layers: MapLayer[]): MapLayer[] => layers.filter(l => l.kind !== 'object').map(l =>
    l.kind === 'group' ? { ...l, layers: terrain(l.layers) } : l)
  return mapArea({ ...map, layers: terrain(map.layers) })
}

export function cellSpacing(map: MapData): number {
  const size = subdivisionSize(map)
  const auto = Math.max(1, Math.ceil(Math.max(size.w, size.h) / 16))
  const prior = map.subdivision?.parameters
  if (prior && (prior.width > 1 || prior.height > 1) && prior.spacing >= Math.max(1, Math.floor(Math.max(size.w, size.h) / 64))) {
    return prior.spacing
  }
  return auto
}

export function sameTerrain(a: MapData, b: MapData): boolean {
  if (a.layers === b.layers && a.tile === b.tile && a.size === b.size && a.tilesets === b.tilesets) return true
  const before = subdivisionSize(a)
  const after = subdivisionSize(b)
  if (before.w !== after.w || before.h !== after.h) return false
  const first = classifyMapTerrain(a)
  const second = classifyMapTerrain(b)
  if (!first || !second) return first === second
  return first.cols === second.cols && first.rows === second.rows && first.tileW === second.tileW &&
    first.tileH === second.tileH && first.grid.every((value, index) => value === second.grid[index])
}

export interface CellPreview {
  subdivision: MapSubdivision
  size: Size
  removed: string[]
  added: string[]
  conflicts: { world: string; region: string; cells: string[] }[]
}


interface Site extends Point {
  key: string
  domain: TerrainDomain
}

function cross(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function area(ring: Point[]): number {
  return ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length]
    return sum + p.x * q.y - p.y * q.x
  }, 0)
}

// Quantize shared intersections before cancelling interior tile edges.
const snap = (n: number) => Math.round(n * 1e7) / 1e7
const vertex = (p: Point) => p.x + ',' + p.y

class Boundary {
  private edges = new Map<string, Map<string, Point>>()

  add(poly: Point[]): void {
    const ring = poly.map(p => ({ x: snap(p.x), y: snap(p.y) }))
    if (ring.length < 3 || area(ring) <= 0) return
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

function crop(poly: Point[], x: number, y: number, right: number, bottom: number): Point[] {
  let result = clipPlane(poly, p => x - p.x)
  result = clipPlane(result, p => p.x - right)
  result = clipPlane(result, p => y - p.y)
  return clipPlane(result, p => p.y - bottom)
}

function terrainGrid(map: MapData, spacing: number) {
  const mask = classifyMapTerrain(map)
  const mixed = mask && mask.landCount && mask.waterCount
  const w = mask?.tileW ?? spacing
  const h = mask?.tileH ?? spacing
  const cols = Math.ceil(map.size.w / w)
  const rows = Math.ceil(map.size.h / h)
  const water = (x: number, y: number) => Boolean(mask && mask.grid[Math.min(mask.rows - 1, y) * mask.cols + Math.min(mask.cols - 1, x)])
  const domain = (x: number, y: number): TerrainDomain => water(x, y) ? 'water' : 'land'
  return { w, h, cols, rows, domain, mixed: Boolean(mixed) }
}

type Grid = ReturnType<typeof terrainGrid>

// Each spacing block has a site for every domain present, plus sites for missed components.
function sitesFor(size: Size, grid: Grid, spacing: number): Site[] {
  const { w, h, cols, rows, domain } = grid
  const sites = new Map<string, Site>()
  const visited = new Uint8Array(cols * rows)
  for (let start = 0; start < visited.length; start++) {
    if (visited[start]) continue
    const terrain = domain(start % cols, Math.floor(start / cols))
    const queue = [start]
    visited[start] = 1
    const enqueue = (i: number) => {
      if (!visited[i] && domain(i % cols, Math.floor(i / cols)) === terrain) {
        visited[i] = 1
        queue.push(i)
      }
    }
    for (let j = 0; j < queue.length; j++) {
      const i = queue[j]
      const col = i % cols
      const row = Math.floor(i / cols)
      if (col) enqueue(i - 1)
      if (col + 1 < cols) enqueue(i + 1)
      if (row) enqueue(i - cols)
      if (row + 1 < rows) enqueue(i + cols)
      const left = col * w
      const top = row * h
      const right = Math.min(size.w, left + w)
      const bottom = Math.min(size.h, top + h)
      for (let bx = Math.floor(left / spacing); bx * spacing < right; bx++) {
        for (let by = Math.floor(top / spacing); by * spacing < bottom; by++) {
          const key = [terrain, bx, by, start % cols, Math.floor(start / cols)].join(':')
          const hash = Math.imul(bx + 1, 73856093) ^ Math.imul(by + 1, 19349663)
          const tx = (bx + ((hash & 65535) + 0.5) / 65536) * spacing
          const ty = (by + ((hash >>> 16) + 0.5) / 65536) * spacing
          const x = Math.max(left, Math.min(right, tx))
          const y = Math.max(top, Math.min(bottom, ty))
          const point = {
            x: (x + (Math.max(left, bx * spacing) + Math.min(right, (bx + 1) * spacing)) / 2) / 2,
            y: (y + (Math.max(top, by * spacing) + Math.min(bottom, (by + 1) * spacing)) / 2) / 2
          }
          const old = sites.get(key)
          if (!old || (point.x - tx) ** 2 + (point.y - ty) ** 2 < (old.x - tx) ** 2 + (old.y - ty) ** 2) {
            sites.set(key, { ...point, key, domain: terrain })
          }
        }
      }
    }
  }
  return [...sites.values()]
}

function fragments(site: Site, poly: Point[], grid: Grid, radius: number): Point[][] {
  const boundary = new Boundary()
  if (!grid.mixed) boundary.add(poly)
  else {
    const { w, h, cols, rows, domain } = grid
    const left = Math.max(0, Math.floor(Math.max(site.x - radius, Math.min(...poly.map(p => p.x))) / w))
    const top = Math.max(0, Math.floor(Math.max(site.y - radius, Math.min(...poly.map(p => p.y))) / h))
    const right = Math.min(cols, Math.ceil(Math.min(site.x + radius, Math.max(...poly.map(p => p.x))) / w))
    const bottom = Math.min(rows, Math.ceil(Math.min(site.y + radius, Math.max(...poly.map(p => p.y))) / h))
    let uniform = true
    for (let y = top; uniform && y < bottom; y++) {
      for (let x = left; x < right; x++) {
        if (domain(x, y) !== site.domain) {
          uniform = false
          break
        }
      }
    }
    if (uniform) {
      boundary.add(crop(poly, left * w, top * h, right * w, bottom * h))
      return boundary.rings()
    }
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        if (domain(x, y) !== site.domain) continue
        boundary.add(crop(poly, x * w, y * h, (x + 1) * w, (y + 1) * h))
      }
    }
  }
  return boundary.rings()
}

function canonical(ring: Point[]): Point[] {
  let start = 0
  for (const [i, p] of ring.entries()) {
    if (p.y < ring[start].y || (p.y === ring[start].y && p.x < ring[start].x)) start = i
  }
  return ring.slice(start).concat(ring.slice(0, start))
}

function cellId(domain: TerrainDomain, outline: Point[], holes: Point[][]): string {
  const text = JSON.stringify([outline, holes])
  let a = 2166136261
  let b = 5381
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619)
    b = Math.imul(b, 33) ^ text.charCodeAt(i)
  }
  return domain + ':' + (a >>> 0).toString(36) + ':' + (b >>> 0).toString(36)
}

export function generateSubdivision(map: MapData, spacing = cellSpacing(map)): MapSubdivision {
  if (!Number.isSafeInteger(spacing) || spacing < 1) throw new Error('Cell spacing must be a positive whole number.')
  map = { ...map, size: subdivisionSize(map) }
  const grid = terrainGrid(map, spacing)
  const sites = sitesFor(map.size, grid, spacing)
  // Each point has a same-domain site within one block diagonal. A more distant
  // bisector than this cannot change the part of a cell inside its terrain.
  const radius = Math.SQRT2 * spacing
  const bucket = (n: number) => Math.floor(n / radius)
  const buckets = new Map<string, Site[]>()
  for (const site of sites) {
    const key = [site.domain, bucket(site.x), bucket(site.y)].join(':')
    const list = buckets.get(key) ?? []
    list.push(site)
    buckets.set(key, list)
  }
  const cells: MapCell[] = []
  for (const site of sites) {
    const nearby: Record<string, Point> = {}
    for (let y = bucket(site.y - 2 * radius); y <= bucket(site.y + 2 * radius); y++) {
      for (let x = bucket(site.x - 2 * radius); x <= bucket(site.x + 2 * radius); x++) {
        for (const other of buckets.get([site.domain, x, y].join(':')) ?? []) {
          if ((site.x - other.x) ** 2 + (site.y - other.y) ** 2 <= 4 * radius ** 2) nearby[other.key] = other
        }
      }
    }
    const poly = voronoiCellPolygon(site.key, nearby, map.size)
    const rings = fragments(site, poly, grid, radius).map(canonical)
    const inner = rings.filter(r => area(r) < 0).sort((a, b) => a[0].y - b[0].y || a[0].x - b[0].x)
    for (const outline of rings.filter(r => area(r) > 0)) {
      const holes = inner.filter(h => formHas({ kind: 'outline', points: outline }, h[0]))
      const id = cellId(site.domain, outline, holes)
      cells.push({ id, site: { x: site.x, y: site.y }, domain: site.domain, outline, holes })
    }
  }
  return { version: 1, parameters: { spacing, width: map.size.w, height: map.size.h }, cells }
}
