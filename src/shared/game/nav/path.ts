import type { Point } from '@shared/shapes'
import { tileNumber, tileOf } from '../../mapLayers/chunk'
import type { NavGrid } from './grid'
import { Heap } from './heap'

const NEIGHBOURS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
]

/** A tile route by move cost, keeping to the tiles of `crossing` zones (as stored on tiles) when given. It holds only the tiles it reaches. */
function search(grid: NavGrid, start: [number, number], goal: [number, number], crossing: Set<number> | null): number[] | null {
  const cost = new Map<number, number>()
  const from = new Map<number, number>()
  const done = new Set<number>()
  const { w, h } = grid.cell
  const low = Math.max(0, grid.minCost)
  const guess = (c: number, r: number) => Math.hypot((c - goal[0]) * w, (r - goal[1]) * h) * low
  const s = tileNumber(start[0], start[1])
  const g = tileNumber(goal[0], goal[1])
  const heap = new Heap()
  cost.set(s, 0)
  heap.push(s, guess(start[0], start[1]))
  while (heap.size) {
    const at = heap.pop()
    if (done.has(at)) continue
    if (at === g) break
    done.add(at)
    const [c, r] = tileOf(at)
    const here = cost.get(at) as number
    for (const [dc, dr] of NEIGHBOURS) {
      const nc = c + dc
      const nr = r + dr
      if (!grid.open(nc, nr)) continue
      if (dc && dr && (!grid.open(c + dc, r) || !grid.open(c, r + dr))) continue
      const next = tileNumber(nc, nr)
      if (done.has(next)) continue
      if (crossing && !crossing.has(grid.storedZone(nc, nr))) continue
      const step = here + Math.hypot(dc * w, dr * h) * grid.costAt(nc, nr)
      if (step >= (cost.get(next) ?? Infinity)) continue
      cost.set(next, step)
      from.set(next, at)
      heap.push(next, step + guess(nc, nr))
    }
  }
  if (!cost.has(g)) return null
  const cells: number[] = []
  for (let at: number | undefined = g; at !== undefined; at = from.get(at)) cells.unshift(at)
  return cells
}

export function findPath(grid: NavGrid, from: Point, to: Point): Point[] | null {
  const start = grid.nearestOpen(...grid.cellOf(from))
  const [gc, gr] = grid.cellOf(to)
  const goal = grid.nearestOpen(gc, gr)
  if (!start || !goal) return null
  const target = goal[0] === gc && goal[1] === gr ? to : grid.centre(goal[0], goal[1])
  const origin = start[0] === grid.cellOf(from)[0] && start[1] === grid.cellOf(from)[1] ? from : grid.centre(start[0], start[1])
  const points = origin === from ? [] : [origin]
  if (grid.clear(origin, target)) return [...points, target]
  let crossing: Set<number> | null = null
  if (grid.route) {
    crossing = grid.route(grid.storedZone(start[0], start[1]), grid.storedZone(goal[0], goal[1]))
    if (!crossing) return null
  }
  const cells = search(grid, start, goal, crossing)
  if (!cells) return null
  const route = cells.map((i) => grid.centre(...tileOf(i)))
  route[0] = origin
  route[route.length - 1] = target
  let at = 0
  while (at < route.length - 1) {
    let far = at + 1
    while (far + 1 < route.length && grid.clear(route[at], route[far + 1])) far++
    points.push(route[far])
    at = far
  }
  return points
}
