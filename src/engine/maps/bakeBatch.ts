import { BAKE_BATCH_DEFAULT, bakeBatch } from '@shared/mapBake/batch'

/** How many chunks a bake holds at once, as the `bakeChunkBatch` setting says (main sends it when the engine starts and when it changes). */
let batch = BAKE_BATCH_DEFAULT

export const engineBakeBatch = (): number => batch

export function setEngineBakeBatch(n: unknown): void {
  batch = bakeBatch(n)
}
