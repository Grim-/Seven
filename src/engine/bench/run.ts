import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import type { BenchAxes, BenchResult, BenchRun, BenchState, ModelEntry } from '@shared/types'
import type { Events } from '@shared/protocol'
import { BENCH_AXES, BENCH_FIT_OVERRIDES, BENCH_WORK_AREA, benchFits, benchValues } from '@shared/bench'
import { newId } from '../util/fs'
import { helpFlags } from '../install/serverBinary'
import { benchExe, serverBuild, serverLease, serverVersion } from '../model/server/install'
import { activeVersion } from '../install/versions'
import { LLAMA_SERVER } from '../install/helpers/llamaServer'
import { machineFacts } from '../machineFacts'
import { machineKeyOf } from './machine'
import { addRun } from './store'
import { countOn, type WorkHandle } from '@shared/work'
import { engineWork } from '../util/work'
import { errorReport } from '@shared/problems'
import { noteFailure } from '../util/report'

const LOG_LINES = 400

/** llama-bench's --progress lines carry "benchmark <i>/<n>" as each test starts. */
const STEP = /benchmark (\d+)\/(\d+)/

type BenchEvent = 'bench.state' | 'bench.log'
type Emit = <K extends BenchEvent>(event: K, payload: Events[K]) => void

/**
 * llama-bench takes a comma-separated list for most flags and runs every combination itself, so a sweep is
 * one process rather than one per row. A flag the installed build does not have is left out instead of
 * being passed and failing the whole run.
 */
export function argsFor(modelFile: string, axes: BenchAxes, flags: string[] | null): string[] {
  const has = (flag: string) => flags === null || flags.includes(flag)
  const args = ['-m', modelFile]
  // Once llama-bench is fitting, it throws away the layer count, the tensor split and the buffer overrides
  // and chooses them itself, so sending them would only record settings that never ran.
  const fitting = benchFits(axes)
  for (const axis of BENCH_AXES) {
    if (fitting && BENCH_FIT_OVERRIDES.includes(axis.key)) continue
    const values = benchValues(axes, axis.key)
      .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
      // llama.cpp names its types and switches in lower case (f16, q8_0, on, off), while Seven's own
      // parameters spell them as a person reads them. The model's argument builder lowercases a select for
      // the same reason; this does it for the same values on the way to llama-bench.
      .map((v) => (axis.numeric ? v : String(v).toLowerCase()))
    if (!values.length || !has(axis.flag)) continue
    args.push(axis.flag, values.join(','))
  }
  if (axes.repetitions && has('-r')) args.push('-r', String(axes.repetitions))
  args.push('-o', 'json')
  if (has('--progress')) args.push('--progress')
  return args
}

function pick(raw: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) if (raw[name] !== undefined && raw[name] !== null) return raw[name]
  return null
}

function num(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function text(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value)
}

/** llama-bench's own label for a test: pp for prompt processing, tg for generation, both for -pg. */
function testLabel(prompt: number | null, gen: number | null): string | null {
  if (prompt && gen) return `pp${prompt}+tg${gen}`
  if (prompt) return `pp ${prompt}`
  if (gen) return `tg ${gen}`
  return null
}

/**
 * One llama-bench JSON record as a result. Field names are read by trying the names llama-bench uses, and
 * the record is kept whole in `raw`, so a renamed or added field in a later build loses nothing and never
 * fails the parse.
 */
export function resultOf(raw: Record<string, unknown>): BenchResult {
  const prompt = num(pick(raw, ['n_prompt']))
  const gen = num(pick(raw, ['n_gen']))
  return {
    raw,
    test: text(pick(raw, ['test'])) ?? testLabel(prompt, gen),
    tokensPerSecond: num(pick(raw, ['avg_ts', 't/s', 'tokens_per_second'])),
    stddev: num(pick(raw, ['stddev_ts'])),
    gpuLayers: num(pick(raw, ['n_gpu_layers', 'ngl'])),
    flashAttn: text(pick(raw, ['flash_attn', 'fa'])),
    threads: num(pick(raw, ['n_threads', 'threads'])),
    batch: num(pick(raw, ['n_batch'])),
    ubatch: num(pick(raw, ['n_ubatch'])),
    cacheTypeK: text(pick(raw, ['type_k', 'cache_type_k'])),
    cacheTypeV: text(pick(raw, ['type_v', 'cache_type_v'])),
    depth: num(pick(raw, ['n_depth']))
  }
}

/**
 * The JSON array llama-bench writes to stdout, which may be preceded by lines that are not JSON; none when it wrote no
 * array (no test finished). Throws when the array it wrote can't be read.
 */
export function resultsIn(out: string): BenchResult[] {
  const start = out.indexOf('[')
  const end = out.lastIndexOf(']')
  if (start === -1 || end <= start) return []
  const parsed: unknown = JSON.parse(out.slice(start, end + 1))
  if (!Array.isArray(parsed)) throw new Error('llama-bench wrote results that are not a list.')
  return parsed.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object').map(resultOf)
}

/** A run's results, or why its output could not be read (none then). */
function readResults(out: string): { results: BenchResult[]; error: string | null } {
  try {
    return { results: resultsIn(out), error: null }
  } catch (err) {
    return { results: [], error: `Could not read llama-bench's results: ${errorReport(err).message}` }
  }
}

/**
 * Runs llama-bench. One run at a time, and never while a model is loaded: llama-bench loads the weights
 * itself, so a run beside a loaded model asks the machine for them twice. The engine refuses rather than
 * unloading on its own, because unloading someone's model under them is not Seven's decision to make.
 */
export class BenchRunner {
  private child: ChildProcess | null = null
  private current: BenchRun | null = null
  private lines: string[] = []
  private release: (() => void) | null = null
  private flags: string[] | null = null
  private asked = false
  private stopped = false
  /** The running run's work (tests done of tests), and how it counts what llama-bench says. */
  private work: { handle: WorkHandle; count: (done: number, total: number) => void } | null = null

  constructor(
    private emit: Emit,
    private loadedModel: () => ModelEntry | null,
    private modelOf: (id: string) => ModelEntry | null
  ) {}

  /** llama-bench's own flag list, read once from its --help and kept for the life of the process. */
  private async readFlags(exe: string): Promise<string[] | null> {
    if (this.asked) return this.flags
    this.asked = true
    this.flags = await new Promise<string[] | null>((resolve) => {
      const child = spawn(exe, ['--help'], { cwd: path.dirname(exe), windowsHide: true })
      let out = ''
      child.stdout?.on('data', (d: Buffer) => (out += d.toString()))
      child.stderr?.on('data', (d: Buffer) => (out += d.toString()))
      // Without its flags every flag is passed, as for a build that can't say; the failure goes to Problems.
      child.once('error', (err) => {
        noteFailure(err, 'bench', "Could not read llama-bench's flags")
        resolve(null)
      })
      child.once('close', () => resolve(out.trim() ? helpFlags(out) : null))
    })
    return this.flags
  }

  state(): BenchState {
    const exe = benchExe()
    const loaded = this.loadedModel()
    return {
      available: exe !== null,
      program: exe,
      folder: activeVersion(LLAMA_SERVER)?.folder ?? null,
      running: this.current,
      log: this.lines,
      blockedBy: this.current ? null : (loaded?.name ?? null),
      flags: this.flags
    }
  }

  private changed(): void {
    this.emit('bench.state', this.state())
  }

  private note(chunk: string): void {
    const lines = chunk.split(/\r?\n|\r/).map((l) => l.trim()).filter(Boolean)
    if (!lines.length) return
    this.lines = [...this.lines, ...lines].slice(-LOG_LINES)
    for (const line of lines) {
      const step = STEP.exec(line)
      if (step) this.work?.count(Number(step[1]) - 1, Number(step[2]))
    }
    this.emit('bench.log', { lines })
  }

  async start(modelId: string, axes: BenchAxes): Promise<BenchRun> {
    if (this.current) throw new Error('A benchmark is already running. Wait for it or stop it first.')
    const exe = benchExe()
    if (!exe) throw new Error(`This llama-server build has no llama-bench in it. Seven looked in ${activeVersion(LLAMA_SERVER)?.folder ?? 'the install folder'}.`)
    const loaded = this.loadedModel()
    if (loaded) throw new Error(`${loaded.name} is loaded. A benchmark loads the model itself, so unload it first and the machine's memory is free for the test.`)
    const model = this.modelOf(modelId)
    if (!model) throw new Error('That model is no longer in Models, so there is nothing to benchmark.')
    if (!model.path) throw new Error(`${model.name} has no file on disk to benchmark.`)

    const flags = await this.readFlags(exe)
    const args = argsFor(model.path, axes, flags)
    const build = serverBuild()
    const run: BenchRun = {
      id: newId('bench'),
      modelId,
      modelName: model.name,
      modelFile: model.path,
      axes,
      args,
      buildVersion: serverVersion(),
      buildLabel: build?.label ?? null,
      machineReadAt: (await machineFacts()).readAt,
      machineKey: await machineKeyOf(),
      startedAt: Date.now(),
      finishedAt: null,
      phase: 'running',
      error: null,
      results: []
    }
    this.current = run
    this.lines = []
    const version = run.buildVersion
    this.release = version ? serverLease(version, `bench:${run.id}`) : null

    const child = spawn(exe, args, { cwd: path.dirname(exe), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    this.child = child
    // Reported as work in tests (from llama-bench's own progress lines) that stopping ends.
    const handle = engineWork.start({ label: `Measuring ${model.name}`, area: BENCH_WORK_AREA, unit: 'tests', subject: run.id, cancel: () => this.kill() })
    this.work = { handle, count: countOn(handle) }
    let out = ''
    child.stdout?.on('data', (d: Buffer) => {
      out += d.toString()
    })
    child.stderr?.on('data', (d: Buffer) => this.note(d.toString()))
    child.once('error', (err) => this.finish(out, err.message))
    child.once('close', (code) => this.finish(out, code === 0 || this.stopped ? null : `llama-bench stopped with exit code ${code ?? 'unknown'}.`))
    this.changed()
    return run
  }

  private finish(out: string, error: string | null): void {
    const run = this.current
    this.child = null
    this.current = null
    this.release?.()
    this.release = null
    const wasStopped = this.stopped
    this.stopped = false
    const read = readResults(out)
    // A stopped run's output may end part way; its unreadable results are only noted in its log.
    const failure = error ?? (wasStopped ? null : read.error)
    const work = this.work
    this.work = null
    if (failure && !wasStopped) work?.handle.fail(new Error(failure))
    else work?.handle.end()
    if (!run) return
    run.results = read.results
    run.finishedAt = Date.now()
    run.phase = wasStopped ? 'stopped' : failure ? 'failed' : 'done'
    run.error = failure
    if (failure) this.note(failure)
    else if (read.error) this.note(read.error)
    // A stopped or failed run is still recorded: what it measured before it ended is worth seeing, and its
    // phase says plainly that it is not a complete result.
    addRun(run)
    this.changed()
  }

  /** Stops the run through its work (finished tests are kept). */
  stop(): boolean {
    if (!this.child) return false
    if (this.work) return engineWork.cancel(this.work.handle.id)
    this.kill()
    return true
  }

  private kill(): void {
    if (!this.child) return
    this.stopped = true
    this.child.kill()
  }
}
