/** All of a grid `width` × `height`, as an area. */
export const wholeArea = (width, height) => ({ column: 0, row: 0, columns: width, rows: height });

/** An area grown by `by` cells on every side, kept to a grid `width` × `height`; an endless `by` gives all of it. */
export function grownArea(area, by, width, height) {
  if (!Number.isFinite(by)) return wholeArea(width, height);
  const column = Math.max(0, area.column - by);
  const row = Math.max(0, area.row - by);
  return {
    column,
    row,
    columns: Math.max(0, Math.min(width, area.column + area.columns + by) - column),
    rows: Math.max(0, Math.min(height, area.row + area.rows + by) - row),
  };
}

/** Values laid over area `from` cut to area `to` (inside `from`). */
export function cutField(values, from, to) {
  const out = new values.constructor(to.columns * to.rows);
  const dx = to.column - from.column;
  const dy = to.row - from.row;
  for (let y = 0; y < to.rows; y++) out.set(values.subarray((y + dy) * from.columns + dx, (y + dy) * from.columns + dx + to.columns), y * to.columns);
  return out;
}

/** A grid `width` × `height` cut into chunks `size` square (those on the right and bottom edges kept to the grid). */
export class ChunkGrid {
  constructor(width, height, size) {
    this.width = width;
    this.height = height;
    this.size = size;
  }

  static key(area) {
    return `${area.column},${area.row}`;
  }

  inside(column, row) {
    return column >= 0 && row >= 0 && column < this.width && row < this.height;
  }

  /** The chunk holding a cell. */
  at(column, row) {
    const c = Math.floor(column / this.size) * this.size;
    const r = Math.floor(row / this.size) * this.size;
    return { column: c, row: r, columns: Math.max(0, Math.min(this.size, this.width - c)), rows: Math.max(0, Math.min(this.size, this.height - r)) };
  }

  /** Every chunk, row by row. */
  all() {
    const out = [];
    for (let row = 0; row < this.height; row += this.size) for (let column = 0; column < this.width; column += this.size) out.push(this.at(column, row));
    return out;
  }

  /** The chunks an area touches, row by row. */
  over(area) {
    const out = [];
    const c0 = Math.max(0, Math.floor(area.column / this.size) * this.size);
    const r0 = Math.max(0, Math.floor(area.row / this.size) * this.size);
    const c1 = Math.min(this.width, area.column + area.columns);
    const r1 = Math.min(this.height, area.row + area.rows);
    for (let row = r0; row < r1; row += this.size) for (let column = c0; column < c1; column += this.size) out.push(this.at(column, row));
    return out;
  }
}

/** Values over `area` put together from the chunks of `grid` it touches: `valuesOf(chunk)` gives a chunk's values. */
export function fieldOver(grid, area, valuesOf) {
  let out = null;
  for (const chunk of grid.over(area)) {
    const values = valuesOf(chunk);
    out ??= new values.constructor(area.columns * area.rows);
    const c0 = Math.max(chunk.column, area.column);
    const c1 = Math.min(chunk.column + chunk.columns, area.column + area.columns);
    for (let r = Math.max(chunk.row, area.row); r < Math.min(chunk.row + chunk.rows, area.row + area.rows); r++) {
      const from = (r - chunk.row) * chunk.columns + c0 - chunk.column;
      out.set(values.subarray(from, from + c1 - c0), (r - area.row) * area.columns + c0 - area.column);
    }
  }
  return out ?? new Uint8Array(area.columns * area.rows);
}

/** How many chunks a memo keeps: a byte a cell, so 4 MB, and several rows of chunks of the widest map (a memo that can't hold the rows an area reaches works each chunk out again and again). */
const HELD_CHUNKS = 4096;

/** Per chunk values worked out once and kept for the chunks used last. */
export class ChunkMemo {
  constructor(work, held = HELD_CHUNKS) {
    this.work = work;
    this.held = held;
    this.kept = new Map();
  }

  of(chunk) {
    const key = ChunkGrid.key(chunk);
    const had = this.kept.get(key);
    if (had) {
      this.kept.delete(key);
      this.kept.set(key, had);
      return had;
    }
    const made = this.work(chunk);
    this.kept.set(key, made);
    if (this.kept.size > this.held) this.kept.delete(this.kept.keys().next().value);
    return made;
  }
}
