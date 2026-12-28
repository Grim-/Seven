/** The cells of `bounds` that are on, kept as a set (only the on cells are held, never the whole bounds). */
export class BoolGrid {
  constructor(bounds, on = null) {
    this.bounds = bounds;
    this.on = on ?? new Set();
  }

  inBounds(cell) {
    return this.bounds.contains(cell);
  }

  offsetOf(cell) {
    return (cell.y - this.bounds.minY) * this.bounds.width + (cell.x - this.bounds.minX);
  }

  get(cell) {
    return this.inBounds(cell) && this.on.has(this.offsetOf(cell));
  }

  set(cell, value) {
    if (!this.inBounds(cell)) return;
    if (value) this.on.add(this.offsetOf(cell));
    else this.on.delete(this.offsetOf(cell));
  }

  copy() {
    return new BoolGrid(this.bounds, new Set(this.on));
  }

  /** The on cells' offsets (row by row over the bounds), in order. */
  offsets() {
    return [...this.on].sort((a, b) => a - b);
  }

  /** The cells of the bounds within `reach` (corner to corner) of an on cell, and the on cells of `also` (a grid over the same bounds), column by column. */
  cellsNear(reach, also = null) {
    const { bounds } = this;
    const near = new Set();
    const add = (offset, r) => {
      const x = bounds.minX + (offset % bounds.width);
      const y = bounds.minY + Math.floor(offset / bounds.width);
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const cell = { x: x + dx, y: y + dy };
          if (this.inBounds(cell)) near.add((cell.x - bounds.minX) * bounds.height + cell.y - bounds.minY);
        }
      }
    };
    for (const offset of this.on) add(offset, reach);
    for (const offset of also?.on ?? []) add(offset, 0);
    return [...near].sort((a, b) => a - b).map((k) => ({ x: bounds.minX + Math.floor(k / bounds.height), y: bounds.minY + (k % bounds.height) }));
  }

  toJSON() {
    return this.offsets();
  }

  static fromJSON(bounds, set = []) {
    const grid = new BoolGrid(bounds);
    for (const i of set) if (i >= 0 && i < bounds.width * bounds.height) grid.on.add(i);
    return grid;
  }
}
