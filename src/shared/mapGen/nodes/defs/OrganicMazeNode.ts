import type { GraphNodeIO, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'

type Grid = { width: number; height: number; values: Float32Array }
type Comp = number | Grid

const N = 1
const E = 2
const S = 4
const W = 8

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge0 ? 1 : 0
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function mulberry32(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = (h ^ (h >>> 13)) | 0
  h = Math.imul(h, 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)

  const a = hash2(ix, iy, seed)
  const b = hash2(ix + 1, iy, seed)
  const c = hash2(ix, iy + 1, seed)
  const d = hash2(ix + 1, iy + 1, seed)

  const top = a + (b - a) * ux
  const bot = c + (d - c) * ux
  return (top + (bot - top) * uy) * 2 - 1
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax
  const vy = by - ay
  const lenSq = vx * vx + vy * vy
  const t = lenSq > 1e-6 ? clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1) : 0
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t))
}

function readComp(io: GraphNodeIO, id: string, fallback: number): { ok: boolean; comp: Comp } {
  const v = io.input(id)
  if (v === undefined || v === null) return { ok: true, comp: fallback }
  if (v.kind !== 'number' || !Array.isArray(v.lanes) || v.lanes.length === 0) return { ok: false, comp: fallback }
  return { ok: true, comp: v.lanes[0] as Comp }
}

function sampleComp(comp: Comp, px: number, py: number, width: number, height: number): number {
  if (typeof comp === 'number') return Number.isFinite(comp) ? comp : 0
  if (comp.width > 0 && comp.height > 0) {
    const sx = comp.width === width ? px : Math.min(comp.width - 1, Math.floor((px / width) * comp.width))
    const sy = comp.height === height ? py : Math.min(comp.height - 1, Math.floor((py / height) * comp.height))
    const v = comp.values[sy * comp.width + sx]
    return Number.isFinite(v) ? v : 0
  }
  return 0
}

function popcount4(bits: number): number {
  return ((bits & 1) !== 0 ? 1 : 0) + ((bits & 2) !== 0 ? 1 : 0) + ((bits & 4) !== 0 ? 1 : 0) + ((bits & 8) !== 0 ? 1 : 0)
}

import { FloatPort, IntPort } from '../ports'

export class OrganicMazeNode extends MapNodeDef {
  readonly id = 'gen_organic_maze'
  readonly label = 'Organic Maze'
  readonly group = 'Map Generators'
  readonly order = 193
  readonly description = 'Generates a connected labyrinth with warped corridors, loop braiding, dead-end masks, and depth.'

  readonly inputs: readonly MapInputSpec[] = [
    new IntPort('cols', 'Columns', { default: 13, span: { min: 3, max: 64, step: 1 }, hint: 'Number of maze cells across the width; height scales automatically.' }),
    new FloatPort('pathWidth', 'Path Width', { default: 0.54, hint: 'Corridor thickness relative to each cell (0.2 thin to 0.85 wide).' }),
    new FloatPort('braid', 'Loop Braiding', { default: 0.2, hint: 'Fraction of dead ends opened into loops (0 = strict tree, 1 = no dead ends).' }),
    new FloatPort('warp', 'Warp', { default: 0.28, hint: 'Organic bending of maze corridors; accepts a mask.' }),
    new FloatPort('softness', 'Edge Softness', { default: 0.08, section: 'Settings', hint: 'Smooth feathering along corridor walls.' }),
    new IntPort('seedOffset', 'Seed Offset', { default: 0, span: { min: -9999, max: 9999, step: 1 }, section: 'Settings', hint: 'Shifts the maze layout independently of the map seed.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('paths', 'Paths', { hint: 'Walkable connected corridor mask.' }),
    new FloatPort('walls', 'Walls', { hint: 'Solid maze wall mask.' }),
    new FloatPort('deadEnds', 'Dead Ends', { hint: 'Mask of remaining dead-end alcoves for loot or traps.' }),
    new FloatPort('depth', 'Depth', { hint: 'Normalized walking distance from the center of the maze.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const width = Math.floor(io.width)
    const height = Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const warpIn = readComp(io, 'warp', 0.28)
    if (!warpIn.ok) {
      io.issue('Warp must be a numeric value or float field.')
      return {}
    }

    const cols = clamp(Math.round(numIn(io, 'cols', 13)), 3, 64)
    const rows = clamp(Math.round(cols * (height / width)), 3, 64)
    const pathWidth = clamp(numIn(io, 'pathWidth', 0.54), 0.15, 0.9)
    const braid = clamp(numIn(io, 'braid', 0.2), 0, 1)
    const softness = clamp(numIn(io, 'softness', 0.08), 0, 0.5)
    const baseSeed = Number.isFinite(io.seed) ? Math.floor(io.seed) : 0
    const seed = (baseSeed + Math.round(numIn(io, 'seedOffset', 0))) | 0

    const rng = mulberry32(seed ^ 0x51f23a9)
    const cellCount = cols * rows
    const passages = new Uint8Array(cellCount)
    const visited = new Uint8Array(cellCount)

    const dirs = [
      { dx: 0, dy: -1, bit: N, opp: S },
      { dx: 1, dy: 0, bit: E, opp: W },
      { dx: 0, dy: 1, bit: S, opp: N },
      { dx: -1, dy: 0, bit: W, opp: E },
    ]

    // Iterative DFS backtracker starting from the center cell
    const startX = Math.floor(cols / 2)
    const startY = Math.floor(rows / 2)
    const startIdx = startY * cols + startX
    const stack: number[] = [startIdx]
    visited[startIdx] = 1

    while (stack.length > 0) {
      const cur = stack[stack.length - 1]
      const cx = cur % cols
      const cy = Math.floor(cur / cols)
      const candidates: number[] = []

      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d].dx
        const ny = cy + dirs[d].dy
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !visited[ny * cols + nx]) {
          candidates.push(d)
        }
      }

      if (candidates.length === 0) {
        stack.pop()
      } else {
        const d = candidates[Math.floor(rng() * candidates.length)]
        const nx = cx + dirs[d].dx
        const ny = cy + dirs[d].dy
        const next = ny * cols + nx
        passages[cur] |= dirs[d].bit
        passages[next] |= dirs[d].opp
        visited[next] = 1
        stack.push(next)
      }
    }

    // Optional braiding: remove a fraction of dead ends to create loops
    if (braid > 0) {
      for (let i = 0; i < cellCount; i++) {
        if (popcount4(passages[i]) !== 1 || rng() > braid) continue
        const cx = i % cols
        const cy = Math.floor(i / cols)
        const closed: number[] = []
        for (let d = 0; d < 4; d++) {
          if ((passages[i] & dirs[d].bit) !== 0) continue
          const nx = cx + dirs[d].dx
          const ny = cy + dirs[d].dy
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) closed.push(d)
        }
        if (closed.length > 0) {
          const d = closed[Math.floor(rng() * closed.length)]
          const next = (cy + dirs[d].dy) * cols + (cx + dirs[d].dx)
          passages[i] |= dirs[d].bit
          passages[next] |= dirs[d].opp
        }
      }
    }

    // BFS distance from center for normalized depth map
    const dist = new Int32Array(cellCount).fill(-1)
    const queue: number[] = [startIdx]
    dist[startIdx] = 0
    let maxDist = 1
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head]
      const cx = cur % cols
      const cy = Math.floor(cur / cols)
      for (let d = 0; d < 4; d++) {
        if ((passages[cur] & dirs[d].bit) === 0) continue
        const next = (cy + dirs[d].dy) * cols + (cx + dirs[d].dx)
        if (dist[next] === -1) {
          dist[next] = dist[cur] + 1
          if (dist[next] > maxDist) maxDist = dist[next]
          queue.push(next)
        }
      }
    }

    const total = width * height
    const outPaths = new Float32Array(total)
    const outWalls = new Float32Array(total)
    const outDeadEnds = new Float32Array(total)
    const outDepth = new Float32Array(total)

    const halfW = pathWidth * 0.5
    const halfSoft = softness * 0.35

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        let mx = ((px + 0.5) / width) * cols
        let my = ((py + 0.5) / height) * rows

        const w = clamp(sampleComp(warpIn.comp, px, py, width, height), 0, 2)
        if (w > 0) {
          mx += valueNoise(mx * 0.65, my * 0.65, seed + 41) * w * 0.55
          my += valueNoise(mx * 0.65 + 19.1, my * 0.65 - 7.3, seed + 97) * w * 0.55
        }

        const cx = clamp(Math.floor(mx), 0, cols - 1)
        const cy = clamp(Math.floor(my), 0, rows - 1)
        const fx = mx - cx
        const fy = my - cy
        const cellIdx = cy * cols + cx
        const mask = passages[cellIdx]

        let d = Math.hypot(fx - 0.5, fy - 0.5)
        if (mask & N) d = Math.min(d, distToSegment(fx, fy, 0.5, 0.5, 0.5, 0))
        if (mask & E) d = Math.min(d, distToSegment(fx, fy, 0.5, 0.5, 1, 0.5))
        if (mask & S) d = Math.min(d, distToSegment(fx, fy, 0.5, 0.5, 0.5, 1))
        if (mask & W) d = Math.min(d, distToSegment(fx, fy, 0.5, 0.5, 0, 0.5))

        const pathVal = 1 - smoothstep(halfW - halfSoft, halfW + halfSoft, d)
        const isDeadEnd = popcount4(mask) === 1 ? 1 : 0

        outPaths[idx] = pathVal
        outWalls[idx] = 1 - pathVal
        outDeadEnds[idx] = pathVal * isDeadEnd
        outDepth[idx] = clamp(dist[cellIdx] / maxDist, 0, 1)
      }
    }

    return {
      paths: { kind: 'number', type: 'float', lanes: [{ width, height, values: outPaths }] },
      walls: { kind: 'number', type: 'float', lanes: [{ width, height, values: outWalls }] },
      deadEnds: { kind: 'number', type: 'float', lanes: [{ width, height, values: outDeadEnds }] },
      depth: { kind: 'number', type: 'float', lanes: [{ width, height, values: outDepth }] },
    }
  }
}

registerMapNode(new OrganicMazeNode())
