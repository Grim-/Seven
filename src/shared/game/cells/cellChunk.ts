import type { Point } from '../../shapes'
import type { CellChunk, MapCell, MapSubdivision } from '../geography'

const read = new WeakMap<CellChunk, MapCell[]>()

/** One chunk's cells kept compactly: each corner once, shared by every cell (and ring) that has it. */
export function packChunk(cells: readonly MapCell[]): CellChunk {
  const corners: number[] = []
  const index = new Map<string, number>()
  const at = (p: Point) => {
    const key = p.x + ',' + p.y
    let i = index.get(key)
    if (i === undefined) {
      i = corners.length / 2
      corners.push(p.x, p.y)
      index.set(key, i)
    }
    return i
  }
  const chunk: CellChunk = {
    corners,
    cells: cells.map((cell) => ({ id: cell.id, domain: cell.domain, site: [cell.site.x, cell.site.y], rings: [cell.outline, ...cell.holes].map((ring) => ring.map(at)) }))
  }
  read.set(chunk, [...cells])
  return chunk
}

/** A chunk's cells, made from how they are kept the first time the chunk is read, then kept while the chunk is. */
export function unpackChunk(chunk: CellChunk): readonly MapCell[] {
  const known = read.get(chunk)
  if (known) return known
  const point = (i: number): Point => ({ x: chunk.corners[2 * i], y: chunk.corners[2 * i + 1] })
  const cells = chunk.cells.map(({ id, domain, site, rings: [outline, ...holes] }) => ({
    id,
    domain,
    site: { x: site[0], y: site[1] },
    outline: outline.map(point),
    holes: holes.map((ring) => ring.map(point))
  }))
  read.set(chunk, cells)
  return cells
}

/** The cells of one chunk of a set of cells (none when it has no such chunk). */
export function chunkCells(grid: MapSubdivision, key: string): readonly MapCell[] {
  const chunk = grid.chunks[key]
  return chunk ? unpackChunk(chunk) : []
}

