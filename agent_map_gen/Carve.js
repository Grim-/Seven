import { noiseAt } from './Noise.js';
import { randomFloat } from './Rng.js';

/** Binary min-heap of cell indices keyed by a cost. */
class CellHeap {
  constructor() {
    this.idx = [];
    this.key = [];
  }
  get size() {
    return this.idx.length;
  }
  push(i, k) {
    const { idx, key } = this;
    idx.push(i);
    key.push(k);
    let c = idx.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (key[p] <= key[c]) break;
      [idx[p], idx[c]] = [idx[c], idx[p]];
      [key[p], key[c]] = [key[c], key[p]];
      c = p;
    }
  }
  pop() {
    const { idx, key } = this;
    const top = idx[0];
    const topKey = key[0];
    const lastI = idx.pop();
    const lastK = key.pop();
    if (idx.length > 0) {
      idx[0] = lastI;
      key[0] = lastK;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < idx.length && key[l] < key[m]) m = l;
        if (r < idx.length && key[r] < key[m]) m = r;
        if (m === c) break;
        [idx[m], idx[c]] = [idx[c], idx[m]];
        [key[m], key[c]] = [key[c], key[m]];
        c = m;
      }
    }
    return { i: top, k: topKey };
  }
}

const STEPS = [
  [0, -1, 1],
  [1, 0, 1],
  [0, 1, 1],
  [-1, 0, 1],
  [1, -1, Math.SQRT2],
  [1, 1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2]
];

/** A copy of `values` stretched to 0..1 over its own low..high span (all 0 when flat or missing). */
export function normalizedField(values, size) {
  const out = new Float32Array(size);
  if (!values) return out;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < size; i++) {
    const v = Number.isFinite(values[i]) ? values[i] : 0;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!(hi > lo)) return out;
  for (let i = 0; i < size; i++) out[i] = ((Number.isFinite(values[i]) ? values[i] : 0) - lo) / (hi - lo);
  return out;
}

/**
 * Cheapest path from `start` to the first cell `isGoal` accepts. Step cost: distance × (1 + costWeight·cost
 * + uphill·rise + wander·noise), with cells already on a path costing `onPath` times as much.
 * Returns the cell indices from start to goal, or [] when no goal is reachable.
 */
function cheapestPath(width, height, start, isGoal, stepCost, diagonal) {
  const size = width * height;
  const dist = new Float64Array(size).fill(Infinity);
  const from = new Int32Array(size).fill(-1);
  const heap = new CellHeap();
  dist[start] = 0;
  heap.push(start, 0);
  const steps = diagonal ? STEPS : STEPS.slice(0, 4);
  let guard = size * 8;
  while (heap.size && guard-- > 0) {
    const { i, k } = heap.pop();
    if (k > dist[i]) continue;
    if (i !== start && isGoal(i)) {
      const path = [];
      for (let c = i; c !== -1; c = from[c]) path.push(c);
      return path.reverse();
    }
    const x = i % width;
    const y = (i - x) / width;
    for (const [dx, dy, d] of steps) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const n = ny * width + nx;
      const next = k + d * stepCost(i, n);
      if (next < dist[n]) {
        dist[n] = next;
        from[n] = i;
        heap.push(n, next);
      }
    }
  }
  return [];
}

/**
 * Path-shaped soft masks between sources and sinks over a cost field. Decides only the shape:
 * what fills it is up to the caller.
 *
 * options: {
 *   width, height, seed,
 *   cost?: Float32Array          lower = preferred (normalized internally),
 *   sources?: Float32Array       cells ≥ 0.5 may start a path,
 *   sinks?: Float32Array         cells ≥ 0.5 end a path (the map border always does),
 *   points?: {x, y}[]            when ≥ 2: paths join these points instead (sources / sinks ignored),
 *   prefer?: Float32Array        paths start at the highest of these first (default: the highest cost),
 *   count, spacing,
 *   costWeight, uphill, wander, diagonal, merge (0..1: how much cheaper existing paths are),
 *   channel (tile radius), variation (0..1), bank (tiles), depthAt(t 0 center..1 edge) → 0..1
 * }
 * Returns { mask, depth, paths } (mask 1 in the channel fading to 0 across the bank; depth inside the channel).
 */
export function carvePaths(options) {
  const { width, height, seed = 0 } = options;
  const size = width * height;
  const cost = normalizedField(options.cost, size);
  const costWeight = Math.max(0, options.costWeight ?? 4);
  const uphill = Math.max(0, options.uphill ?? 0);
  const wander = Math.max(0, options.wander ?? 0.3);
  const merge = Math.min(1, Math.max(0, options.merge ?? 0.6));
  const noise = new Float32Array(size);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) noise[y * width + x] = noiseAt(seed + 77, x, y, 0.15);

  const onPath = new Uint8Array(size);
  const stepCost = (a, b) => {
    const base = 1 + costWeight * cost[b] + uphill * 10 * Math.max(0, cost[b] - cost[a]) + wander * 4 * noise[b];
    return onPath[b] ? base * (1 - merge) + 0.05 : base;
  };
  const border = (i) => {
    const x = i % width;
    const y = (i - x) / width;
    return x === 0 || y === 0 || x === width - 1 || y === height - 1;
  };
  const isSink = (i) => border(i) || (options.sinks ? options.sinks[i] >= 0.5 : false);
  const paths = [];
  const record = (path) => {
    if (!path.length) return;
    for (const c of path) onPath[c] = 1;
    paths.push(path);
  };

  const points = (options.points ?? []).map((p) => ({
    x: Math.max(0, Math.min(width - 1, Math.round(p.x))),
    y: Math.max(0, Math.min(height - 1, Math.round(p.y)))
  }));
  if (points.length >= 2) {
    const joined = [0];
    while (joined.length < points.length) {
      let best = null;
      for (const a of joined) {
        for (let b = 0; b < points.length; b++) {
          if (joined.includes(b)) continue;
          const d = Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
          if (!best || d < best.d) best = { a, b, d };
        }
      }
      joined.push(best.b);
      const goal = points[best.b].y * width + points[best.b].x;
      record(cheapestPath(width, height, points[best.a].y * width + points[best.a].x, (i) => i === goal, stepCost, options.diagonal !== false));
    }
  } else {
    const count = Math.max(0, Math.round(options.count ?? 3));
    const spacing = Math.max(0, options.spacing ?? Math.min(width, height) * 0.14);
    const prefer = options.prefer ?? cost;
    const candidates = [];
    for (let i = 0; i < size; i++) {
      if (isSink(i)) continue;
      if (options.sources && !(options.sources[i] >= 0.5)) continue;
      const score = -prefer[i];
      candidates.push({ i, score: score + randomFloat(seed, 'carve-tie', i) * 1e-3 });
    }
    candidates.sort((a, b) => a.score - b.score);
    const starts = [];
    for (const c of candidates) {
      if (starts.length >= count) break;
      const x = c.i % width;
      const y = (c.i - x) / width;
      if (starts.some((s) => Math.hypot(s.x - x, s.y - y) < spacing)) continue;
      starts.push({ i: c.i, x, y });
    }
    for (const s of starts) {
      record(cheapestPath(width, height, s.i, (i) => isSink(i) || (merge > 0 && onPath[i] === 1), stepCost, options.diagonal !== false));
    }
  }

  const mask = new Float32Array(size);
  const depth = new Float32Array(size);
  const channel = Math.max(0.5, options.channel ?? 1);
  const variation = Math.min(1, Math.max(0, options.variation ?? 0.3));
  const bank = Math.max(0, options.bank ?? 1.5);
  const depthAt = options.depthAt ?? ((t) => 1 - t);
  for (const path of paths) {
    for (let k = 0; k < path.length; k++) {
      const c = path[k];
      const cx = c % width;
      const cy = (c - cx) / width;
      const r = Math.max(0.5, channel * (1 + variation * (noise[c] - 0.5) * 2));
      const reach = Math.ceil(r + bank);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const d = Math.hypot(dx, dy);
          const n = ny * width + nx;
          const m = d <= r ? 1 : bank > 0 ? Math.max(0, 1 - (d - r) / bank) : 0;
          if (m > mask[n]) mask[n] = m;
          if (d <= r) {
            const dep = Math.max(0, Math.min(1, depthAt(d / r)));
            if (dep > depth[n]) depth[n] = dep;
          }
        }
      }
    }
  }
  return { mask, depth, paths };
}

/** Connected groups (4-neighbour) of cells where `on(i)` holds. */
function groupsOf(width, height, on) {
  const size = width * height;
  const seen = new Uint8Array(size);
  const groups = [];
  for (let s = 0; s < size; s++) {
    if (seen[s] || !on(s)) continue;
    const group = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop();
      group.push(i);
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of STEPS.slice(0, 4)) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (!seen[n] && on(n)) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}

/**
 * Area shapes flooded over a field. Decides only the shape.
 *
 * options: {
 *   width, height, values (any range; normalized internally),
 *   mode: 'depressions' (fill every pit up to its spill point) | 'below' (everything under `level`),
 *   level (0..1, 'below'),
 *   seeds?: Float32Array  only basins touching a cell ≥ 0.5 are kept,
 *   minArea (tiles), softness (0..1 of depth over which the mask fades in)
 * }
 * Returns { mask, depth } (depth 0..1 relative to the deepest basin).
 */
export function fillBasins(options) {
  const { width, height } = options;
  const size = width * height;
  const n = normalizedField(options.values, size);
  const level = new Float64Array(size);
  if (options.mode === 'below') {
    const at = Math.min(1, Math.max(0, options.level ?? 0.3));
    level.fill(at);
  } else {
    const filled = new Float64Array(size).fill(Infinity);
    const heap = new CellHeap();
    for (let i = 0; i < size; i++) {
      const x = i % width;
      const y = (i - x) / width;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        filled[i] = n[i];
        heap.push(i, n[i]);
      }
    }
    while (heap.size) {
      const { i, k } = heap.pop();
      if (k > filled[i]) continue;
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of STEPS.slice(0, 4)) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        const v = Math.max(n[j], filled[i]);
        if (v < filled[j]) {
          filled[j] = v;
          heap.push(j, v);
        }
      }
    }
    for (let i = 0; i < size; i++) level[i] = filled[i];
  }

  const raw = new Float32Array(size);
  for (let i = 0; i < size; i++) raw[i] = Math.max(0, level[i] - n[i]);
  const minArea = Math.max(0, Math.round(options.minArea ?? 0));
  const keep = new Uint8Array(size);
  for (const group of groupsOf(width, height, (i) => raw[i] > 0)) {
    if (group.length < minArea) continue;
    if (options.seeds && !group.some((i) => options.seeds[i] >= 0.5)) continue;
    for (const i of group) keep[i] = 1;
  }

  let deepest = 0;
  for (let i = 0; i < size; i++) if (keep[i] && raw[i] > deepest) deepest = raw[i];
  const softness = Math.max(0, options.softness ?? 0.1);
  const mask = new Float32Array(size);
  const depth = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    if (!keep[i]) continue;
    const d = deepest > 0 ? raw[i] / deepest : 0;
    depth[i] = d;
    mask[i] = softness > 0 ? Math.min(1, d / softness) : 1;
  }
  return { mask, depth };
}
