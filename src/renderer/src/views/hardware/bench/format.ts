import type { ShellTrait } from '../../../components/ui'
import { BENCH_AXES, type BenchAxisDef, type BenchSettings } from '@shared/bench'
import type { BenchRun } from '@shared/types'

/** llama-bench's own repetition count when -r is not given. */
export const DEFAULT_REPETITIONS = 5

export const speed = (v: number | null): string => (v === null ? '—' : v.toFixed(1))

export const axisChip = (axis: BenchAxisDef, value: string | number, tone: ShellTrait['tone'] = 'idle'): ShellTrait => ({
  key: axis.key,
  label: `${axis.label} ${value}`,
  tone,
  hint: axis.flag
})

/** The settings a result or pick reports, as chips; `only` limits them to some axes. */
export function settingChips(r: BenchSettings, only?: BenchAxisDef[], tone?: ShellTrait['tone']): ShellTrait[] {
  return (only ?? BENCH_AXES.filter((a) => !a.perTest)).flatMap((axis) => {
    const value = axis.read?.(r)
    return value === null || value === undefined || value === '' ? [] : [axisChip(axis, value, tone)]
  })
}

/** Seconds one repetition of one test took on this model before, as the median of its finished runs. */
export function secondsPerRep(runs: BenchRun[]): number | null {
  const each = runs
    .filter((r) => r.phase === 'done' && r.finishedAt && r.results.length)
    .map((r) => (r.finishedAt! - r.startedAt) / 1000 / r.results.length / (r.axes.repetitions ?? DEFAULT_REPETITIONS))
    .sort((a, b) => a - b)
  return each.length ? each[Math.floor(each.length / 2)] : null
}

