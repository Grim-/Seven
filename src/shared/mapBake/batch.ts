/** The bounds and default of how many chunks a bake holds at once (the `bakeChunkBatch` setting). */
export const BAKE_BATCH_MIN = 1
export const BAKE_BATCH_MAX = 256
export const BAKE_BATCH_DEFAULT = 4

/** A batch size kept to its bounds (whole chunks). */
export function bakeBatch(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.max(BAKE_BATCH_MIN, Math.min(BAKE_BATCH_MAX, n))) : BAKE_BATCH_DEFAULT
}

/** `keys` in batches of `size`. */
export function inBatches<T>(keys: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < keys.length; i += size) out.push(keys.slice(i, i + size))
  return out
}
