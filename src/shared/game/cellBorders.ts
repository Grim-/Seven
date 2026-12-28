import type { Point } from '../shapes'
import type { CellData, MapCells } from './cells/MapCells'
import type { MapCell } from './geography'

export type Segment = readonly [Point, Point]

/** A piece of border between two owners (or an owner and nothing). */
export interface OwnerBorder {
  segment: Segment
  owner: string
  neighbour: string | null
}

/** Border pieces split into those touching a highlighted owner and the rest; cheap, for lighting regions as they change. */
export function splitBorders(borders: readonly OwnerBorder[], highlighted: readonly string[]): { normal: Segment[]; active: Segment[] } {
  const normal: Segment[] = []
  const active: Segment[] = []
  for (const b of borders) {
    const lit = highlighted.includes(b.owner) || (b.neighbour !== null && highlighted.includes(b.neighbour))
    ;(lit ? active : normal).push(b.segment)
  }
  return { normal, active }
}

/**
 * The borders between the owners of a map's cells (a world's regions). Edges are split at coastline junctions before
 * comparing neighbours, since a long edge can meet several owners on the far side. Every border is listed once. With
 * `among`, only the borders of those cells (the ones in view).
 */
export function ownerBorders(cells: MapCells, owners: CellData<string>, among: readonly MapCell[] = cells.all()): OwnerBorder[] {
  const borders: OwnerBorder[] = []
  for (const cell of among) {
    const owner = owners[cell.id]
    if (!owner) continue
    for (const ring of [cell.outline, ...cell.holes]) {
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]
        const cuts = cells.crossings(p, q)
        for (let j = 1; j < cuts.length; j++) {
          const a = cuts[j - 1]
          const b = cuts[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const length = Math.hypot(dx, dy)
          if (!length) continue
          // Rings have their filled side on the right in screen coordinates.
          const delta = Math.min(length / 4, Math.sqrt(Number.EPSILON) * cells.spacing)
          const neighbour = cells.dataAt(owners, { x: (a.x + b.x) / 2 + (dy * delta) / length, y: (a.y + b.y) / 2 - (dx * delta) / length })
          if (neighbour === owner || (neighbour && neighbour < owner)) continue
          borders.push({ segment: [a, b], owner, neighbour: neighbour || null })
        }
      })
    }
  }
  return borders
}
