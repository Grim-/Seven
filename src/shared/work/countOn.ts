import type { WorkHandle } from './types'

/**
 * Reports a count told whole (`done` of `total`, as a graph run tells its nodes) on `work`, which counts in steps; `from`
 * is what `work` has counted already (a resumed download's bytes on disk).
 */
export function countOn(work: WorkHandle, from = 0): (done: number, total: number) => void {
  let told = from
  return (done, total) => {
    work.total(total)
    if (done > told) work.step(done - told)
    told = Math.max(told, done)
  }
}
