import { AROUND, CARDINALS } from '../CellRect.js';

const PATH_FLOOR_NEIGHBOURS = 2;

export class CellularAutomataWorker {
  constructor(def = {}) {
    this.def = def;
  }

  /** How far from floor a cell can be and still be changed (or draw a random number): only those cells are visited. */
  get reach() {
    return 1;
  }

  /** The cells this worker visits, column by column: those within `reach` of floor. */
  cells(context, currentState) {
    return currentState.cellsNear(this.reach);
  }

  apply(context, dungeonGrid, currentState) {}

  canAffectCell(context, cell) {
    const { bounds, mapMargin, dungeon } = context;
    if (cell.x - bounds.minX < mapMargin || cell.y - bounds.minY < mapMargin) return false;
    if (bounds.maxX - cell.x < mapMargin || bounds.maxY - cell.y < mapMargin) return false;
    return !dungeon.gridManager.isCellProtected(cell);
  }

  countWallNeighbors(cell, grid) {
    let count = 0;
    for (const dir of CARDINALS) {
      const neighbor = { x: cell.x + dir.x, y: cell.y + dir.y };
      if (grid.inBounds(neighbor) && !grid.get(neighbor)) count++;
    }
    return count;
  }

  isPathCell(cell, grid) {
    if (!grid.get(cell)) return false;

    let cardinalFloorNeighbors = 0;
    for (const dir of CARDINALS) {
      const neighbor = { x: cell.x + dir.x, y: cell.y + dir.y };
      if (grid.inBounds(neighbor) && grid.get(neighbor)) cardinalFloorNeighbors++;
    }
    return cardinalFloorNeighbors <= PATH_FLOOR_NEIGHBOURS;
  }
}

export class CAWorker_SmoothCorners extends CellularAutomataWorker {
  apply(context, dungeonGrid, currentState) {
    const query = context.dungeon.queryManager;

    for (const cell of this.cells(context, currentState)) {
      if (!this.canAffectCell(context, cell)) continue;
      if (currentState.get(cell)) continue;
      if (query.isCornerWall(cell, currentState) && context.rng.chance(this.def.randomchance ?? 0.7)) dungeonGrid.set(cell, true);
    }
  }
}

export class CAWorker_FillSmallGaps extends CellularAutomataWorker {
  get reach() {
    return 0;
  }

  apply(context, dungeonGrid, currentState) {
    const dungeon = context.dungeon;
    const isCorridorCell = (c) => dungeon.connectionManager.allConnections.some((conn) => conn.corridoor?.cellIsOnCorridoor(c));

    for (const cell of this.cells(context, currentState)) {
      if (!this.canAffectCell(context, cell)) continue;
      if (!currentState.get(cell)) continue;
      if (isCorridorCell(cell)) continue;
      if (this.isSmallFloorGap(cell, currentState) && !this.isPathCell(cell, currentState)) dungeonGrid.set(cell, false);
    }
  }

  isSmallFloorGap(cell, grid) {
    if (!grid.get(cell)) return false;

    let wallCount = 0;
    for (const dir of AROUND) {
      const neighbor = { x: cell.x + dir.x, y: cell.y + dir.y };
      if (grid.inBounds(neighbor) && !grid.get(neighbor)) wallCount++;
    }
    return wallCount >= (this.def.wallcount ?? 5);
  }
}

export class CAWorker_RemoveIslands extends CellularAutomataWorker {
  apply(context, dungeonGrid, currentState) {
    const query = context.dungeon.queryManager;
    if (fewestSides(context) < (this.def.neighbourkillcount ?? 2)) {
      throw new Error(`Remove islands with a kill count of ${this.def.neighbourkillcount} turns cells far from any floor to floor; give it at most ${fewestSides(context)}.`);
    }

    for (const cell of this.cells(context, currentState)) {
      if (!this.canAffectCell(context, cell)) continue;
      if (currentState.get(cell)) continue;
      if (query.countCardinalWallNeighbors(cell, currentState) < (this.def.neighbourkillcount ?? 2)) dungeonGrid.set(cell, true);
    }
  }
}

export class CAWorker_NaturalWalls extends CellularAutomataWorker {
  apply(context, dungeonGrid, currentState) {
    const birththreshold = this.def.birththreshold ?? 4;
    const deaththreshold = this.def.deaththreshold ?? 3;
    const randomchance = this.def.randomchance ?? 0.5;
    const growthchancefactor = this.def.growthchancefactor ?? 0.5;
    const query = context.dungeon.queryManager;
    const rng = context.rng;

    // A wall far from floor still draws a number when it has few enough walls beside it: those draws are skipped over.
    const far = new FarDraws(context, (sides) => sides <= deaththreshold);
    for (const cell of currentState.cellsNear(1, context.dungeon.gridManager.protectionGrid)) {
      rng.counter += far.upTo(cell);
      if (!this.canAffectCell(context, cell)) continue;

      const floor = currentState.get(cell);
      if (floor && (!query.isNearRoomEdge(cell, currentState) || this.isPathCell(cell, currentState))) continue;

      const wallNeighbors = this.countWallNeighbors(cell, currentState);

      if (floor) {
        if (wallNeighbors >= birththreshold && rng.chance(randomchance)) dungeonGrid.set(cell, false);
      } else if (wallNeighbors <= deaththreshold && rng.chance(randomchance * growthchancefactor)) {
        if (query.countFloorNeighbors(cell, currentState) >= 1) dungeonGrid.set(cell, true);
      }
    }
    rng.counter += far.upTo(null);
  }
}

export class CAWorker_AddAlcoves extends CellularAutomataWorker {
  apply(context, dungeonGrid, currentState) {
    for (const cell of this.cells(context, currentState)) {
      if (!this.canAffectCell(context, cell)) continue;
      if (currentState.get(cell)) continue;
      if (this.isSuitableForAlcove(cell, currentState) && context.rng.chance(this.def.randomchance ?? 0.3)) dungeonGrid.set(cell, true);
    }
  }

  isSuitableForAlcove(cell, grid) {
    if (grid.get(cell)) return false;

    for (const dir of CARDINALS) {
      const neighbor = { x: cell.x + dir.x, y: cell.y + dir.y };
      const twoAway = { x: cell.x + dir.x * 2, y: cell.y + dir.y * 2 };
      if (grid.inBounds(neighbor) && grid.inBounds(twoAway) && grid.get(neighbor) && grid.get(twoAway)) return true;
    }
    return false;
  }
}

export class CAWorker_CaveDecorator extends CellularAutomataWorker {
  apply(context, dungeonGrid, currentState) {
    const query = context.dungeon.queryManager;

    for (const cell of this.cells(context, currentState)) {
      if (!this.canAffectCell(context, cell)) continue;
      if (currentState.get(cell) || !query.isWallNearFloor(cell, currentState)) continue;
      if (!context.rng.chance(this.def.randomchance ?? 0.3)) continue;

      const nearestFloor = query.findNearestFloor(cell, currentState);
      if (!nearestFloor) continue;

      const nextCell = { x: cell.x + Math.sign(nearestFloor.x - cell.x), y: cell.y + Math.sign(nearestFloor.y - cell.y) };
      if (!this.canAffectCell(context, nextCell)) continue;
      if (currentState.inBounds(nextCell) && !currentState.get(nextCell)) dungeonGrid.set(nextCell, true);
    }
  }
}

/** How many of a cell's four sides lie inside the bounds. */
function sidesIn(bounds, x, y) {
  return 4 - (x === bounds.minX) - (x === bounds.maxX) - (y === bounds.minY) - (y === bounds.maxY);
}

/** The fewest sides inside the bounds of any cell the automata may change (those off the map margin). */
function fewestSides(context) {
  const { bounds, mapMargin } = context;
  const x0 = bounds.minX + mapMargin;
  const x1 = bounds.maxX - mapMargin;
  const y0 = bounds.minY + mapMargin;
  const y1 = bounds.maxY - mapMargin;
  if (x1 < x0 || y1 < y0) return Infinity;
  return Math.min(sidesIn(bounds, x0, y0), sidesIn(bounds, x1, y0), sidesIn(bounds, x0, y1), sidesIn(bounds, x1, y1));
}

/**
 * Counts the numbers drawn by walls far from any floor (all their sides walls) that a worker skips, column by column
 * between the cells it visits: such a wall draws when `draws(sides inside the bounds)` holds and it is off the margin.
 */
class FarDraws {
  constructor(context, draws) {
    this.bounds = context.bounds;
    this.margin = context.mapMargin;
    this.draws = draws;
    this.last = -1;
  }

  /** The draws skipped since the cell visited last, up to `cell` (null: to the end of the bounds). */
  upTo(cell) {
    const { bounds } = this;
    const h = bounds.height;
    const end = cell ? (cell.x - bounds.minX) * h + cell.y - bounds.minY : bounds.width * h;
    let count = 0;
    for (let k = this.last + 1; k < end; ) {
      const column = Math.floor(k / h);
      const stop = Math.min(end, (column + 1) * h);
      count += this.inColumn(bounds.minX + column, bounds.minY + k - column * h, bounds.minY + stop - 1 - column * h);
      k = stop;
    }
    this.last = end;
    return count;
  }

  /** The draws of the far walls of column `x` from row `y0` to `y1`. */
  inColumn(x, y0, y1) {
    const { bounds, margin } = this;
    if (x - bounds.minX < margin || bounds.maxX - x < margin) return 0;
    const lo = Math.max(y0, bounds.minY + margin);
    const hi = Math.min(y1, bounds.maxY - margin);
    if (hi < lo) return 0;
    const edges = [...new Set([bounds.minY, bounds.maxY])].filter((y) => y >= lo && y <= hi);
    const inner = 4 - (x === bounds.minX) - (x === bounds.maxX);
    let count = this.draws(inner) ? hi - lo + 1 - edges.length : 0;
    for (const y of edges) if (this.draws(sidesIn(bounds, x, y))) count++;
    return count;
  }
}

export class CellularAutomataManager {
  static applyRules(context, steps) {
    const reg = context.reg;
    const dungeonGrid = context.dungeon.gridManager.dungeonGrid;
    const ordered = [...steps].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

    for (const step of ordered) {
      const def = reg.def('automata', step.automata);
      const Cls = reg.dungeonClass('automataworker', def.workerclass);
      const worker = new Cls(def);

      for (let i = 0; i < (step.iterations ?? 1); i++) {
        worker.apply(context, dungeonGrid, dungeonGrid.copy());
      }
    }
  }
}

export const AUTOMATA_WORKER_CLASSES = {
  CAWorker_SmoothCorners,
  CAWorker_FillSmallGaps,
  CAWorker_RemoveIslands,
  CAWorker_NaturalWalls,
  CAWorker_AddAlcoves,
  CAWorker_CaveDecorator,
};
