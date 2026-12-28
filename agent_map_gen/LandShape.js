import { ChunkMemo, cutField, fieldOver, grownArea } from './Area.js';
import { eachPieceOver, piecesOver } from './Pieces.js';

export const LAND = 1;
export const VOID = 0;
export const BARRIER = 255;
export const MAX_EDGE_RINGS = 8;

export const CARDINALS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const DIAGONALS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export const AROUND = [...CARDINALS, ...DIAGONALS];

export function interiorLand(options = {}) {
  return (options.rim ?? 2) + 1;
}

export function edgeRings(grid, rings, interior) {
  const { mask, width, height } = grid;
  const out = new Uint8Array(width * height).fill(interior);
  const distance = new Int32Array(width * height).fill(-1);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== VOID) continue;
    out[i] = BARRIER;
    distance[i] = 0;
    queue[tail++] = i;
  }

  while (head < tail) {
    const cell = queue[head++];
    const next = distance[cell] + 1;
    if (next > rings) continue;

    const x = cell % width;
    const y = (cell - x) / width;

    for (const [dx, dy] of AROUND) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;

      const index = ny * width + nx;
      if (distance[index] >= 0) continue;

      distance[index] = next;
      out[index] = BARRIER - next;
      queue[tail++] = index;
    }
  }

  return out;
}

/**
 * The land of a shaper that makes a land mass, worked out a chunk at a time over `map.grid`: its tidied land with the
 * edge cleared (`inEdge`), only the pieces `keep(pieces)` keeps, the seas those enclose filled in, and `rings` edge
 * rings. Gives `over(area)`.
 */
export function landMassPlan(shaper, map, { inEdge, keep, rings }) {
  const { grid } = map;
  const isLand = (v) => v === LAND;
  const isSea = (v) => v === VOID;
  const cleared = new ChunkMemo((chunk) => {
    const mask = shaper.tidied(map, chunk);
    for (let y = 0; y < chunk.rows; y++) {
      for (let x = 0; x < chunk.columns; x++) if (inEdge(chunk.column + x, chunk.row + y)) mask[y * chunk.columns + x] = VOID;
    }
    return mask;
  });
  const lands = piecesOver(grid, (chunk) => cleared.of(chunk), isLand);
  const kept = keep(lands);
  const held = new ChunkMemo((chunk) => {
    const mask = cleared.of(chunk).slice();
    eachPieceOver(grid, chunk, (c) => cleared.of(c), isLand, lands, (i, piece) => {
      if (piece >= 0 && !kept(piece)) mask[i] = VOID;
    });
    return mask;
  });
  const seas = piecesOver(grid, (chunk) => held.of(chunk), isSea);
  const filled = new ChunkMemo((chunk) => {
    const mask = held.of(chunk).slice();
    eachPieceOver(grid, chunk, (c) => held.of(c), isSea, seas, (i, piece) => {
      if (piece >= 0 && !seas.touchesEdge(piece)) mask[i] = LAND;
    });
    return mask;
  });
  return {
    over: (area) => {
      const around = grownArea(area, rings, map.width, map.height);
      const mask = fieldOver(grid, around, (chunk) => filled.of(chunk));
      return cutField(edgeRings({ mask, width: around.columns, height: around.rows }, rings, shaper.interior), around, area);
    },
  };
}
