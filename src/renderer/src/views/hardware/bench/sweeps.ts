import type { BenchAxisKey } from '@shared/bench'
import { axisOf } from '@shared/bench'
import { suggestFor, type BenchContext, type Picked } from './picked'

/** A one-click comparison: these axes swept over their suggestions, on top of the model's own settings. */
export interface BenchSweep {
  label: string
  hint: string
  axes: BenchAxisKey[]
  values?: Picked
}

export const BENCH_SWEEPS: BenchSweep[] = [
  { label: 'GPU layers', hint: 'None, half and all layers on the GPU', axes: ['gpuLayers'] },
  { label: 'Fit to memory', hint: 'llama-bench fits as much as the GPU holds', axes: ['fitTarget'], values: { fitTarget: ['0'] } },
  { label: 'Flash attention', hint: 'Every flash attention setting', axes: ['flashAttn'] },
  { label: 'Cache types', hint: 'Every K and V cache type together', axes: ['cacheTypeK', 'cacheTypeV'] },
  { label: 'Micro-batch', hint: 'Micro-batch sizes', axes: ['ubatch'] },
  { label: 'Threads', hint: 'Half and all CPU threads', axes: ['threads'] },
  { label: 'Context depth', hint: 'Speed as the chat gets longer', axes: ['depth'] }
]

/** The values a sweep sets, or null when this build or this model has nothing to compare for it. */
export function sweepValues(sweep: BenchSweep, ctx: BenchContext): Picked | null {
  const out: Picked = {}
  for (const key of sweep.axes) {
    const axis = axisOf(key)
    if (!axis || !ctx.has(axis.flag)) return null
    const values = sweep.values?.[key] ?? suggestFor(axis, ctx)
    if (!values.length || (!sweep.values?.[key] && values.length < 2)) return null
    out[key] = values
  }
  return out
}
