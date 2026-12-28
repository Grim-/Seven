import type { BenchAxes, BenchResult } from './types'

export type BenchAxisKey = Exclude<keyof BenchAxes, 'repetitions'>

/** The settings a result or a best pick carries, under the names both share. */
export type BenchSettings = Pick<BenchResult, 'gpuLayers' | 'flashAttn' | 'cacheTypeK' | 'cacheTypeV' | 'batch' | 'ubatch' | 'threads' | 'depth'> & {
  raw?: Record<string, unknown>
}

/** What an axis's suggestions are worked out from: this model, this machine, and Seven's own parameter. */
export interface BenchSuggestContext {
  layers: number | null
  cores: number | null
  options: string[] | null
}

export type BenchGroupKey = 'test' | 'offload' | 'attention' | 'throughput'

/**
 * The axes a benchmark can compare, each with the llama-bench flag it becomes. One table, used by the
 * engine to build the arguments and by the window to draw the form, so a flag can never be named twice and
 * drift. Values are passed as a comma-separated list, which is how llama-bench runs every combination in
 * one process.
 */
export interface BenchAxisDef {
  key: BenchAxisKey
  flag: string
  label: string
  hint: string
  numeric: boolean
  group: BenchGroupKey
  /** Values to offer as chips. */
  suggest: (ctx: BenchSuggestContext) => string[]
  /** The value a result ran with, when llama-bench reports it. */
  read?: (r: BenchSettings) => string | number | null
  /** A test-size axis: each value is its own test inside every combination rather than a combination of its own. */
  perTest?: boolean
  /** Fitting: any value here hands the layer count to llama-bench. */
  fits?: boolean
  /** Thrown away by llama-bench while it fits. */
  fitOverrides?: boolean
  /** What a skipped saved value of this axis's parameter becomes in a run, e.g. Seven's "fit what you can". */
  whenSkipped?: { key: BenchAxisKey; values: string[] }
}

const rawNumber = (r: BenchSettings, name: string): number | null => {
  const n = Number(r.raw?.[name])
  return Number.isFinite(n) ? n : null
}

const halves = (n: number | null): string[] => (n ? [...new Set(['0', String(Math.floor(n / 2)), String(n)])] : [])

/** Where a benchmark run is reported (`@shared/work`), on the run's id: tests done of tests. */
export const BENCH_WORK_AREA = 'bench'

export const BENCH_AXES: BenchAxisDef[] = [
  { key: 'prompt', flag: '-p', label: 'Prompt tokens', hint: 'Tokens read in one go. Measures reading speed.', numeric: true, group: 'test', perTest: true, suggest: () => ['128', '512', '2048'], read: (r) => rawNumber(r, 'n_prompt') },
  { key: 'gen', flag: '-n', label: 'Generated tokens', hint: 'Tokens written one by one. Measures writing speed.', numeric: true, group: 'test', perTest: true, suggest: () => ['32', '128', '512'], read: (r) => rawNumber(r, 'n_gen') },
  { key: 'depth', flag: '-d', label: 'Context depth', hint: 'Tokens already in the context before the test, as deep into a chat.', numeric: true, group: 'test', suggest: () => ['0', '4096', '16384'], read: (r) => r.depth },
  {
    key: 'gpuLayers',
    flag: '-ngl',
    label: 'GPU layers',
    hint: 'Layers put on the GPU. Empty puts all of them there.',
    numeric: true,
    group: 'offload',
    fitOverrides: true,
    suggest: ({ layers }) => (layers ? halves(layers) : ['0', '99']),
    read: (r) => r.gpuLayers,
    whenSkipped: { key: 'fitTarget', values: ['0'] }
  },
  { key: 'fitTarget', flag: '-fitt', label: 'Free memory to leave', hint: 'MiB left free on each device while llama-bench fits the model.', numeric: true, group: 'offload', fits: true, suggest: () => ['0', '256', '512', '1024'] },
  { key: 'fitMinCtx', flag: '-fitc', label: 'Smallest context', hint: 'The context fitting must leave room for.', numeric: true, group: 'offload', fits: true, suggest: () => ['4096', '8192', '16384'] },
  { key: 'flashAttn', flag: '-fa', label: 'Flash attention', hint: '', numeric: false, group: 'attention', suggest: ({ options }) => options ?? ['on', 'off'], read: (r) => r.flashAttn },
  { key: 'cacheTypeK', flag: '-ctk', label: 'K cache', hint: '', numeric: false, group: 'attention', suggest: ({ options }) => options ?? ['f16', 'q8_0', 'q4_0'], read: (r) => r.cacheTypeK },
  { key: 'cacheTypeV', flag: '-ctv', label: 'V cache', hint: '', numeric: false, group: 'attention', suggest: ({ options }) => options ?? ['f16', 'q8_0', 'q4_0'], read: (r) => r.cacheTypeV },
  { key: 'batch', flag: '-b', label: 'Batch', hint: '', numeric: true, group: 'throughput', suggest: () => ['512', '1024', '2048'], read: (r) => r.batch },
  { key: 'ubatch', flag: '-ub', label: 'Micro-batch', hint: '', numeric: true, group: 'throughput', suggest: () => ['128', '256', '512'], read: (r) => r.ubatch },
  { key: 'threads', flag: '-t', label: 'Threads', hint: '', numeric: true, group: 'throughput', suggest: ({ cores }) => halves(cores).filter((v) => v !== '0'), read: (r) => r.threads }
]

/** A group of axes in the form. `ways` are alternative sets of its axes, of which one is in use at a time. */
export interface BenchGroup {
  key: BenchGroupKey
  label: string
  open: boolean
  ways?: { key: string; label: string; hint: string; axes: BenchAxisKey[]; seed?: Partial<Record<BenchAxisKey, string[]>> }[]
}

export const BENCH_GROUPS: BenchGroup[] = [
  { key: 'test', label: 'Test', open: true },
  {
    key: 'offload',
    label: 'GPU offload',
    open: true,
    ways: [
      { key: 'layers', label: 'Set layers', hint: 'You pick how many layers go on the GPU.', axes: ['gpuLayers'] },
      { key: 'fit', label: 'Fit to memory', hint: 'llama-bench picks the layers, context and split that fit.', axes: ['fitTarget', 'fitMinCtx'], seed: { fitTarget: ['0'] } }
    ]
  },
  { key: 'attention', label: 'Attention and cache', open: false },
  { key: 'throughput', label: 'Batch and threads', open: false }
]

export const axisOf = (key: BenchAxisKey): BenchAxisDef | undefined => BENCH_AXES.find((a) => a.key === key)

export function benchValues(axes: BenchAxes, key: BenchAxisKey): (string | number)[] {
  return (axes[key] ?? []) as (string | number)[]
}

/** How many settings combinations the sweep makes. */
export function benchCombinations(axes: BenchAxes): number {
  return BENCH_AXES.filter((a) => !a.perTest).reduce((n, a) => n * Math.max(1, benchValues(axes, a.key).length), 1)
}

/** How many tests llama-bench will run: every combination runs one test per prompt size and one per generation size. */
export function benchTests(axes: BenchAxes): number {
  const sizes = BENCH_AXES.filter((a) => a.perTest).reduce((n, a) => n + Math.max(1, benchValues(axes, a.key).length), 0)
  return benchCombinations(axes) * Math.max(1, sizes)
}

/** The values picked for an axis, as llama-bench needs them: numbers for a numeric axis, words otherwise. */
export function benchAxisValues(items: string[], numeric: boolean): (string | number)[] {
  const parts = items.map((p) => p.trim()).filter(Boolean)
  return numeric ? parts.map(Number).filter((n) => Number.isFinite(n)) : parts
}

export const BENCH_TEST_AXES: BenchAxisKey[] = BENCH_AXES.filter((a) => a.group === 'test').map((a) => a.key)
export const BENCH_FIT_AXES: BenchAxisKey[] = BENCH_AXES.filter((a) => a.fits).map((a) => a.key)
export const BENCH_FIT_OVERRIDES: BenchAxisKey[] = BENCH_AXES.filter((a) => a.fitOverrides).map((a) => a.key)

/** True when this sweep asks llama-bench to fit the model to the card, which overrides the layer count. */
export function benchFits(axes: BenchAxes): boolean {
  return BENCH_FIT_AXES.some((key) => benchValues(axes, key).length > 0)
}

export type BenchTestKind = 'reading' | 'writing'

/** Prompt processing (reading) or generation (writing), from the sizes llama-bench records. Null for a combined test. */
export function benchTestKind(r: BenchSettings & { test?: string | null }): BenchTestKind | null {
  const prompt = rawNumber(r, 'n_prompt') ?? 0
  const gen = rawNumber(r, 'n_gen') ?? 0
  if (gen > 0 && prompt > 0) return null
  if (gen > 0) return 'writing'
  if (prompt > 0) return 'reading'
  const test = (r.test ?? '').toLowerCase()
  if (test.startsWith('tg')) return 'writing'
  if (test.startsWith('pp')) return 'reading'
  return null
}
