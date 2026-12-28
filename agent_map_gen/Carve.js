import { noiseAt } from './Noise.js';

/** Binary min-heap of cell indices keyed by a cost. */
export class CellHeap {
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

/** The steps a path takes from a cell: `[dx, dy, distance]`, the four sides first, then the corners. */
export const PATH_STEPS = [
  [0, -1, 1],
  [1, 0, 1],
  [0, 1, 1],
  [-1, 0, 1],
  [1, -1, Math.SQRT2],
  [1, 1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2]
];

/** How far around one of its cells a path can mark: its widest channel and its bank. */
function pathReach(channel = 1, variation = 0.3, bank = 1.5) {
  const c = Math.max(0.5, channel);
  const v = Math.min(1, Math.max(0, variation));
  return Math.ceil(Math.max(0.5, c * (1 + v)) + Math.max(0, bank));
}

/** The noise a path's cost and width wander by at a cell. */
export function pathNoise(seed, x, y) {
  return noiseAt(seed + 77, x, y, 0.15);
}

/**
 * The soft masks of paths (cells row by row over a map `width` × `height`) over `area`: 1 in the channel fading to 0
 * across the bank, and the depth inside the channel; each path cell's width wanders by `pathNoise`.
 */
export function stampPaths({ paths, width, height, area, seed = 0, channel = 1, variation = 0.3, bank = 1.5, depthAt = (t) => 1 - t }) {
  const mask = new Float32Array(area.columns * area.rows);
  const depth = new Float32Array(area.columns * area.rows);
  const ch = Math.max(0.5, channel);
  const vary = Math.min(1, Math.max(0, variation));
  const bk = Math.max(0, bank);
  const far = pathReach(channel, variation, bank);
  for (const path of paths) {
    for (const c of path) {
      const cx = c % width;
      const cy = (c - cx) / width;
      if (cx < area.column - far || cy < area.row - far || cx >= area.column + area.columns + far || cy >= area.row + area.rows + far) continue;
      const r = Math.max(0.5, ch * (1 + vary * (pathNoise(seed, cx, cy) - 0.5) * 2));
      const reach = Math.ceil(r + bk);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (nx < area.column || ny < area.row || nx >= area.column + area.columns || ny >= area.row + area.rows) continue;
          const d = Math.hypot(dx, dy);
          const n = (ny - area.row) * area.columns + nx - area.column;
          const m = d <= r ? 1 : bk > 0 ? Math.max(0, 1 - (d - r) / bk) : 0;
          if (m > mask[n]) mask[n] = m;
          if (d <= r) {
            const dep = Math.max(0, Math.min(1, depthAt(d / r)));
            if (dep > depth[n]) depth[n] = dep;
          }
        }
      }
    }
  }
  return { mask, depth };
}
