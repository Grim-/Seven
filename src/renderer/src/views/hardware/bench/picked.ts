import type { BenchAxes, BenchResult, BenchRun, MachineFacts, ModelConfig, ModelEntry, ParamDef } from '@shared/types'
import { BENCH_AXES, BENCH_FIT_AXES, BENCH_TEST_AXES, axisOf, benchAxisValues, type BenchAxisDef, type BenchAxisKey } from '@shared/bench'

/** The values chosen per axis, as the form holds them. */
export type Picked = Partial<Record<BenchAxisKey, string[]>>

export interface BenchContext {
  params: ParamDef[]
  model: ModelEntry
  facts: MachineFacts | null
  has: (flag: string) => boolean
}

/** The model parameter an axis maps to, matched by flag so nothing is keyed on a parameter's name. */
export function paramFor(axis: BenchAxisDef, params: ParamDef[]): ParamDef | undefined {
  return params.find((p) => (p.flag ?? []).includes(axis.flag))
}

export function suggestFor(axis: BenchAxisDef, ctx: BenchContext): string[] {
  return axis.suggest({ layers: ctx.model.info?.layers ?? null, cores: ctx.facts?.cpu.cores ?? null, options: paramFor(axis, ctx.params)?.options ?? null })
}

export const pickedFits = (picked: Picked): boolean => BENCH_FIT_AXES.some((k) => (picked[k]?.length ?? 0) > 0)

export function axesOf(picked: Picked, repetitions: number | null): BenchAxes {
  const out: BenchAxes = {}
  for (const axis of BENCH_AXES) {
    const values = benchAxisValues(picked[axis.key] ?? [], axis.numeric)
    if (values.length) Object.assign(out, { [axis.key]: values })
  }
  if (repetitions) out.repetitions = repetitions
  return out
}

export function pickedOf(axes: BenchAxes): Picked {
  const out: Picked = {}
  for (const axis of BENCH_AXES) {
    const values = (axes[axis.key] ?? []) as (string | number)[]
    if (values.length) out[axis.key] = values.map(String)
  }
  return out
}

/** A run's settings with one result's own values in place of the swept ones. */
export function pickedOfResult(run: BenchRun, r: BenchResult): Picked {
  const out = pickedOf(run.axes)
  const fitting = pickedFits(out)
  for (const axis of BENCH_AXES) {
    if (axis.perTest || (fitting && axis.fitOverrides)) continue
    const value = axis.read?.(r)
    if (value !== null && value !== undefined) out[axis.key] = [String(value)]
  }
  return out
}

/**
 * The model's own saved settings as benchmark axes. Benchmarking a model as Seven actually runs it is the
 * only measurement that lines up with its replies, so it is where every run starts. A parameter value the
 * parameter itself marks as skipped (GPU layers at -1) becomes what its axis says it means in a run.
 */
export function asRun(config: ModelConfig | null, ctx: BenchContext): Picked {
  const out: Picked = {}
  if (!config) return out
  for (const axis of BENCH_AXES) {
    if (BENCH_TEST_AXES.includes(axis.key) || !ctx.has(axis.flag)) continue
    const param = paramFor(axis, ctx.params)
    const value = param ? config[param.key] : undefined
    if (!param || value === undefined || value === null || value === '' || typeof value === 'boolean') continue
    if (param.skip?.includes(value)) {
      const then = axis.whenSkipped
      const target = then && axisOf(then.key)
      if (then && target && ctx.has(target.flag)) out[then.key] = then.values
      continue
    }
    out[axis.key] = [String(value)]
  }
  return out
}

/** Replaces some axes, keeping fitting and a layer count from both being set. */
export function withAxes(base: Picked, next: Picked): Picked {
  const out: Picked = { ...base, ...next }
  const keys = Object.keys(next) as BenchAxisKey[]
  const strip = (pred: (a: BenchAxisDef) => boolean | undefined) => BENCH_AXES.filter((a) => pred(a) && !keys.includes(a.key)).forEach((a) => delete out[a.key])
  if (keys.some((k) => axisOf(k)?.fits && next[k]?.length)) strip((a) => a.fitOverrides)
  if (keys.some((k) => axisOf(k)?.fitOverrides && next[k]?.length)) strip((a) => a.fits)
  return out
}
