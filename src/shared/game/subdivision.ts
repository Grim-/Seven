import { mapBounds, spaceArea, type MapData, type MapSpace } from '../maps'
import { sameArea } from '../mapLayers/area'
import type { Bounds, Point, Size } from '../shapes'
import { Boundary, outlinesWithHoles, snap } from './cellRings'
import type { CellLoss } from './cellLosses'
import { newCellId, SUBDIVISION_VERSION, type MapCell, type MapSubdivision } from './geography'
import { chunkArea, chunkSizeOf } from './cells/chunks'
import { packChunk } from './cells/cellChunk'
import type { CellArea } from './cells/CellGrid'
import { joinedRings, type CellRoom } from './cells/CellRoom'
import { eachChunkedTerrain, groundChunks, mapTerrain, sameTerrainGrid, sameTypes, terrainLayers, TerrainTypes, type ChunkRead, type MapTerrain, type TerrainDomain, type TerrainSource } from './mapTerrain'
import { clipPlane, voronoiCellPolygon } from './voronoi'

/** How many of the largest cells span the map's longer side. */
const CELLS_ACROSS = 40
/** The largest cells are never smaller than this many tiles across. */
const COARSE_MIN_TILES = 2
/** At least this many of the largest cells span a chunk, however big the map. */
const CELLS_ACROSS_CHUNK = 4
/** Where terrain types meet, cells halve in size up to this many times, but never below one tile. */
const FINER_STEPS = 2

/** The largest and smallest cells, in pixels: the largest is the smallest doubled `steps` times. */
export interface CellSizes {
  coarse: number
  fine: number
  steps: number
}

/**
 * The sizes a set of cells was made with, so cells made later sit beside them alike: the smallest is kept with them, the
 * largest is read from the chunk with the fewest cells (open ground, one cell to a block).
 */
export function sizesOfCells(cells: MapSubdivision): CellSizes {
  const { spacing: fine, chunkWidth, chunkHeight } = cells.parameters
  const fewest = Object.values(cells.chunks).reduce((least, chunk) => Math.min(least, chunk.cells.length || least), Infinity)
  const across = Math.sqrt((chunkWidth * chunkHeight) / fewest)
  const steps = Math.max(0, Math.min(FINER_STEPS, Math.round(Math.log2(Math.max(across, fine) / fine))))
  return { coarse: fine * 2 ** steps, fine, steps }
}

/**
 * Cell sizes for a map, from its size and tile size: the largest (open ground) and the smallest (where terrain types
 * meet), in whole pixels, the largest an exact power of two times the smallest so blocks always line up.
 */
export function cellSizes(map: MapSpace): CellSizes {
  const size = mapBounds(map)
  const tile = Math.max(1, Math.min(map.tile.w || 1, map.tile.h || 1))
  const { chunkWidth, chunkHeight } = chunkSizeOf(map)
  const wanted = Math.max(1, Math.ceil(Math.max(size.w / CELLS_ACROSS, size.h / CELLS_ACROSS, tile * COARSE_MIN_TILES)))
  const largest = Math.min(wanted, Math.ceil(chunkWidth / CELLS_ACROSS_CHUNK), Math.ceil(chunkHeight / CELLS_ACROSS_CHUNK))
  let steps = FINER_STEPS
  while (steps > 0 && largest / 2 ** steps < tile) steps--
  const fine = Math.max(1, Math.ceil(largest / 2 ** steps))
  return { coarse: fine * 2 ** steps, fine, steps }
}

export function sameTerrain(a: MapSpace, b: MapSpace, source: TerrainSource): boolean {
  if (a.layers === b.layers && a.tile === b.tile && a.tilesets === b.tilesets) return true
  if (!sameArea(spaceArea(a), spaceArea(b))) return false
  const first = mapTerrain(a, source)
  const second = mapTerrain(b, source)
  if (!first || !second) return first === second
  return sameTerrainGrid(first, second)
}

/**
 * `sameTerrain` of a stored map read a chunk at a time (`outline`, its chunks through `read`: only those its ground
 * layers keep, one at a time) and a map held (`b`), chunk by chunk.
 */
export function sameTerrainChunked(outline: MapSpace, read: ChunkRead, b: MapSpace, source: TerrainSource): boolean {
  if (!sameArea(spaceArea(outline), spaceArea(b))) return false
  const second = mapTerrain(b, source)
  const typer = new TerrainTypes(outline, source)
  let same = true
  const visited = eachChunkedTerrain(outline, typer, read, (key, part) => {
    if (same && second) same = sameTypes(typer, second, part.chunk(key), second.grid.chunk(key))
  })
  if (!visited || !second) return !visited && !second
  // A chunk only `b` keeps has some terrain type the stored map hasn't there.
  return same && second.grid.keys().every((key) => visited.has(key)) && Math.max(1, outline.tile.w) === second.tileW && Math.max(1, outline.tile.h) === second.tileH
}

export interface CellPreview {
  /** The map the cells were made for (an imported file read over the map, as one complete map), with them. */
  map: MapData
  /** The imported complete map's cells. */
  subdivision: MapSubdivision
  /** The imported map's box, in its own pixels. */
  box: Bounds
  removed: string[]
  added: string[]
  /** What goes with the removed cells: each world's region on them, and which of its cells go. */
  conflicts: CellLoss[]
}


interface Site extends Point {
  key: string
  domain: TerrainDomain
}

function crop(poly: Point[], x: number, y: number, right: number, bottom: number): Point[] {
  let result = clipPlane(poly, p => x - p.x)
  result = clipPlane(result, p => p.x - right)
  result = clipPlane(result, p => y - p.y)
  return clipPlane(result, p => p.y - bottom)
}

/** The terrain of one area of the map (a chunk), in that area's own tiles: tile (0, 0) is its top-left. */
function terrainGrid(area: CellArea, terrain: MapTerrain | null, fine: number, room: CellRoom | null) {
  const w = terrain?.tileW ?? fine
  const h = terrain?.tileH ?? fine
  const cols = Math.ceil(area.w / w)
  const rows = Math.ceil(area.h / h)
  const left = Math.round(area.x / w)
  const top = Math.round(area.y / h)
  // Past the map's edge there is no terrain, so what hangs over it is a cell of its own.
  const type = (x: number, y: number): number => (terrain ? terrain.grid.at(x + left, y + top) : 0)
  // A tile with no room for new cells has none of any terrain.
  const domain = (x: number, y: number): TerrainDomain | null => (room && !room.has(x, y) ? null : terrain ? terrain.groups[type(x, y)] : '')
  let mixed = room !== null
  for (let y = 0; terrain && !mixed && y < rows; y++) for (let x = 0; !mixed && x < cols; x++) mixed = domain(x, y) !== domain(0, 0)
  return { w, h, cols, rows, type, domain, mixed, room }
}

type Grid = ReturnType<typeof terrainGrid>

interface Block {
  x: number
  y: number
  size: number
}

/** Whether more than one terrain type lies under a block. */
function detailed(block: Block, area: Size, grid: Grid): boolean {
  const left = Math.floor(block.x / grid.w)
  const top = Math.floor(block.y / grid.h)
  const right = Math.min(grid.cols, Math.ceil(Math.min(area.w, block.x + block.size) / grid.w))
  const bottom = Math.min(grid.rows, Math.ceil(Math.min(area.h, block.y + block.size) / grid.h))
  const first = grid.type(left, top)
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (grid.type(x, y) !== first) return true
  return false
}

/** The map in blocks: the largest size over open ground, halved where terrain types meet, down to `fine`. */
function blocksFor(area: Size, grid: Grid, coarse: number, fine: number): Block[] {
  const out: Block[] = []
  const split = (block: Block) => {
    if (block.x >= area.w || block.y >= area.h) return
    if (block.size <= fine || !detailed(block, area, grid)) {
      out.push(block)
      return
    }
    const half = block.size / 2
    for (const [dx, dy] of [[0, 0], [half, 0], [0, half], [half, half]]) split({ x: block.x + dx, y: block.y + dy, size: half })
  }
  for (let y = 0; y < area.h; y += coarse) for (let x = 0; x < area.w; x += coarse) split({ x, y, size: coarse })
  return out
}

// Each block has a site for every terrain group present, plus sites for missed components.
function sitesFor(size: Size, grid: Grid, blocks: Block[], fine: number, origin: Point): Site[] {
  const { w, h, cols, rows, domain } = grid
  const fineCols = Math.ceil(size.w / fine)
  const blockAt = new Int32Array(fineCols * Math.ceil(size.h / fine))
  blocks.forEach((b, index) => {
    const cells = b.size / fine
    for (let y = b.y / fine; y < b.y / fine + cells; y++) for (let x = b.x / fine; x < b.x / fine + cells; x++) {
      if (x < fineCols && y * fineCols + x < blockAt.length) blockAt[y * fineCols + x] = index
    }
  })
  const sites = new Map<string, Site>()
  const visited = new Uint8Array(cols * rows)
  for (let start = 0; start < visited.length; start++) {
    if (visited[start]) continue
    const terrain = domain(start % cols, Math.floor(start / cols))
    if (terrain === null) continue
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
      const touched = new Set<number>()
      for (let fx = Math.floor(left / fine); fx * fine < right; fx++) {
        for (let fy = Math.floor(top / fine); fy * fine < bottom; fy++) touched.add(blockAt[fy * fineCols + fx])
      }
      for (const index of touched) {
        const b = blocks[index]
        const key = [terrain, index, start % cols, Math.floor(start / cols)].join(':')
        const hash = Math.imul(Math.round((b.x + origin.x) / fine) + 1, 73856093) ^ Math.imul(Math.round((b.y + origin.y) / fine) + 1, 19349663)
        const tx = b.x + (((hash & 65535) + 0.5) / 65536) * b.size
        const ty = b.y + (((hash >>> 16) + 0.5) / 65536) * b.size
        const x = Math.max(left, Math.min(right, tx))
        const y = Math.max(top, Math.min(bottom, ty))
        const point = {
          x: (x + (Math.max(left, b.x) + Math.min(right, b.x + b.size)) / 2) / 2,
          y: (y + (Math.max(top, b.y) + Math.min(bottom, b.y + b.size)) / 2) / 2
        }
        const old = sites.get(key)
        if (!old || (point.x - tx) ** 2 + (point.y - ty) ** 2 < (old.x - tx) ** 2 + (old.y - ty) ** 2) {
          sites.set(key, { ...point, key, domain: terrain })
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
    const { room } = grid
    if (room) {
      const parts: Point[][] = []
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          if (domain(x, y) === site.domain) parts.push(...room.within(x, y, crop(poly, x * w, y * h, (x + 1) * w, (y + 1) * h)))
        }
      }
      return joinedRings(parts)
    }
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

/**
 * Makes new cells for a map, chunk by chunk: every chunk it has ground in (or only those in `only`) on its own, all of the
 * chunk whatever the map's edge, each cell wholly inside its chunk. Each cell gets its id here, once; making cells again gives new cells with new ids. `ground` is the map's
 * terrain when its tiles are not held (read a chunk at a time, `chunkedMapTerrain`); else it is read from its tiles.
 */
export function generateSubdivision(map: MapSpace, source: TerrainSource, only?: readonly string[], ground?: MapTerrain | null): MapSubdivision {
  const sizes = cellSizes(map)
  const parameters = { spacing: sizes.fine, ...chunkSizeOf(map) }
  const terrain = ground === undefined ? mapTerrain(map, source) : ground
  const tiles = new Map(terrainLayers(map).map((l) => [l.id, l.chunks]))
  const chunks: MapSubdivision['chunks'] = {}
  for (const key of only ?? groundChunks(map, (id) => Object.keys(tiles.get(id) ?? {}))) {
    const cells = chunkCells(chunkArea(parameters, key), terrain, sizes)
    if (cells.length) chunks[key] = packChunk(cells)
  }
  return { version: SUBDIVISION_VERSION, parameters, chunks }
}

/** New cells of one area of the map (a chunk), in map pixels, each wholly inside it; with `room`, only there. */
export function chunkCells(area: CellArea, terrain: MapTerrain | null, { coarse, fine }: Pick<CellSizes, 'coarse' | 'fine'>, room: CellRoom | null = null): MapCell[] {
  const size = { w: area.w, h: area.h }
  const grid = terrainGrid(area, terrain, fine, room)
  const sites = sitesFor(size, grid, blocksFor(size, grid, coarse, fine), fine, area)
  // Each point has a same-domain site within the diagonal of its block, never more than the largest block's. A more
  // distant bisector than this cannot change the part of a cell inside its terrain.
  const radius = Math.SQRT2 * coarse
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
    const poly = voronoiCellPolygon(site.key, nearby, size)
    const shift = (ring: Point[]) => ring.map((p) => ({ x: snap(p.x + area.x), y: snap(p.y + area.y) }))
    for (const { outline, holes } of outlinesWithHoles(fragments(site, poly, grid, radius))) {
      cells.push({ id: newCellId(site.domain), site: { x: site.x + area.x, y: site.y + area.y }, domain: site.domain, outline: shift(outline), holes: holes.map(shift) })
    }
  }
  return cells
}
