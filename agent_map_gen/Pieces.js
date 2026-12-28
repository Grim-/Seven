/** One chunk's cells labelled by connected piece (side by side, not corner to corner) of the cells where `inside` holds: 0 outside, 1… per piece in scan order. */
export function labelPieces(values, width, height, inside) {
  const labels = new Int32Array(width * height);
  let count = 0;
  const stack = [];
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || !inside(values[start])) continue;
    labels[start] = ++count;
    stack.push(start);
    while (stack.length) {
      const at = stack.pop();
      const x = at % width;
      const y = (at - x) / width;
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, y > 0 ? at - width : -1, y < height - 1 ? at + width : -1]) {
        if (next < 0 || labels[next] || !inside(values[next])) continue;
        labels[next] = count;
        stack.push(next);
      }
    }
  }
  return { labels, count };
}

/**
 * Every connected piece of the cells where a test holds across all of a field, gathered a chunk at a time: each chunk's
 * pieces are joined to its neighbours' across the chunk borders. Per piece it keeps its size, its first cell (row by row
 * over the map) and whether it touches the map's edge. It holds only the pieces, and one row of chunk borders at a time.
 */
export class Pieces {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.parent = [];
    this.sizes = [];
    this.firsts = [];
    this.edges = [];
    /** Per chunk (by its top-left cell), the id of its piece 1. */
    this.bases = new Map();
    /** The ids along the right edge of the chunk added last, and along the bottom edge of the row above, by column. */
    this.left = null;
    this.above = new Map();
  }

  /** The piece a chunk's label belongs to, joined across the map; -1 for none. */
  pieceOf(chunk, label) {
    const base = this.bases.get(`${chunk.column},${chunk.row}`);
    return label > 0 && base !== undefined ? this.find(base + label - 1) : -1;
  }

  /** The id a chunk's label was given when its chunk was added (before joining: `root` joins it). */
  local(chunk, label) {
    const base = this.bases.get(`${chunk.column},${chunk.row}`);
    if (base === undefined) throw new Error(`Chunk ${chunk.column},${chunk.row} was never added.`);
    return base + label - 1;
  }

  /** The piece an id is joined into across the map. */
  root(id) {
    return this.find(id);
  }

  size(piece) {
    return this.sizes[this.find(piece)];
  }

  /** The piece's first cell, row by row over the map. */
  first(piece) {
    return this.firsts[this.find(piece)];
  }

  touchesEdge(piece) {
    return this.edges[this.find(piece)];
  }

  /** Every piece, by its first cell (row by row over the map). */
  all() {
    const out = [];
    for (let id = 0; id < this.parent.length; id++) if (this.parent[id] === id) out.push(id);
    return out.sort((a, b) => this.firsts[a] - this.firsts[b]);
  }

  /** The biggest piece (the first one met, row by row, of those as big); -1 when there is none. */
  largest() {
    let best = -1;
    for (let id = 0; id < this.parent.length; id++) {
      if (this.parent[id] !== id) continue;
      if (best < 0 || this.sizes[id] > this.sizes[best] || (this.sizes[id] === this.sizes[best] && this.firsts[id] < this.firsts[best])) best = id;
    }
    return best;
  }

  /** Adds a chunk's pieces (`labelPieces` over it), chunks added row by row, and joins them to the pieces of the chunks left of and above it. */
  add(chunk, labels, count) {
    const left = chunk.column > 0 ? this.left : null;
    const above = this.above.get(chunk.column) ?? null;
    const base = this.parent.length;
    this.bases.set(`${chunk.column},${chunk.row}`, base);
    for (let k = 0; k < count; k++) {
      this.parent.push(base + k);
      this.sizes.push(0);
      this.firsts.push(Infinity);
      this.edges.push(false);
    }
    const { columns: w, rows: h } = chunk;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const label = labels[y * w + x];
        if (!label) continue;
        const id = base + label - 1;
        const c = chunk.column + x;
        const r = chunk.row + y;
        this.sizes[id]++;
        this.firsts[id] = Math.min(this.firsts[id], r * this.width + c);
        if (c === 0 || r === 0 || c === this.width - 1 || r === this.height - 1) this.edges[id] = true;
      }
    }
    const idAt = (i) => (labels[i] ? base + labels[i] - 1 : -1);
    for (let y = 0; y < h && left; y++) if (left[y] >= 0 && idAt(y * w) >= 0) this.union(left[y], idAt(y * w));
    for (let x = 0; x < w && above; x++) if (above[x] >= 0 && idAt(x) >= 0) this.union(above[x], idAt(x));
    const right = new Int32Array(h);
    const bottom = new Int32Array(w);
    for (let y = 0; y < h; y++) right[y] = idAt(y * w + w - 1);
    for (let x = 0; x < w; x++) bottom[x] = idAt((h - 1) * w + x);
    this.left = right;
    this.above.set(chunk.column, bottom);
  }

  find(id) {
    let root = id;
    while (this.parent[root] !== root) root = this.parent[root];
    for (let at = id; this.parent[at] !== root; ) {
      const next = this.parent[at];
      this.parent[at] = root;
      at = next;
    }
    return root;
  }

  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    const [keep, gone] = ra < rb ? [ra, rb] : [rb, ra];
    this.parent[gone] = keep;
    this.sizes[keep] += this.sizes[gone];
    this.firsts[keep] = Math.min(this.firsts[keep], this.firsts[gone]);
    this.edges[keep] = this.edges[keep] || this.edges[gone];
  }
}

/**
 * The pieces of a grid where `inside` holds over all of a map, a chunk at a time: `valuesOf(chunk)` gives a chunk's
 * values (`grid.all()` gives the chunks row by row).
 */
export function piecesOver(grid, valuesOf, inside) {
  const pieces = new Pieces(grid.width, grid.height);
  for (const chunk of grid.all()) {
    const { labels, count } = labelPieces(valuesOf(chunk), chunk.columns, chunk.rows, inside);
    pieces.add(chunk, labels, count);
  }
  return pieces;
}

/**
 * Per cell of `area`, the piece it is in (-1 outside every piece), labelling each chunk `area` touches as `piecesOver`
 * labelled it: `at(i, piece)` with i a cell of `area`.
 */
export function eachPieceOver(grid, area, valuesOf, inside, pieces, at) {
  for (const chunk of grid.over(area)) {
    const { labels } = labelPieces(valuesOf(chunk), chunk.columns, chunk.rows, inside);
    const c0 = Math.max(chunk.column, area.column);
    const r0 = Math.max(chunk.row, area.row);
    const c1 = Math.min(chunk.column + chunk.columns, area.column + area.columns);
    const r1 = Math.min(chunk.row + chunk.rows, area.row + area.rows);
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) at((r - area.row) * area.columns + c - area.column, pieces.pieceOf(chunk, labels[(r - chunk.row) * chunk.columns + c - chunk.column]));
    }
  }
}
