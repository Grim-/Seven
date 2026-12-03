import type { BenchBest, BenchPick, BenchResult, BenchRun, ModelStats, ParamDef } from '@shared/types'
import { BENCH_AXES, BENCH_TEST_AXES, benchTestKind } from '@shared/bench'
import { serverVersion } from '../model/server/install'
import { machineKeyOf } from './machine'
import { listRuns } from './store'

/**
 * A run is stale when it was not measured on this build and this machine. Its numbers are kept — they are
 * still what happened — but they are left out of what Seven calls best, because a different build or card
 * makes them a different measurement, not a comparable one.
 */
function isStale(run: BenchRun, build: string | null, machine: string | null): boolean {
  if (run.buildVersion !== null && build !== null && run.buildVersion !== build) return true
  return run.machineKey !== null && machine !== null && run.machineKey !== machine
}

/**
 * The model settings a result maps to, matched by the llama-bench flag against each parameter's own flags.
 * Nothing is keyed on a parameter's name, so a parameter that gains or loses a flag needs no change here,
 * and a setting Seven has no parameter for is simply not offered.
 */
function settingsOf(result: BenchResult, params: ParamDef[]): BenchPick['settings'] {
  const out: BenchPick['settings'] = []
  for (const axis of BENCH_AXES) {
    if (BENCH_TEST_AXES.includes(axis.key)) continue
    const value = axis.read?.(result)
    if (value === null || value === undefined || value === '') continue
    const param = params.find((p) => (p.flag ?? []).includes(axis.flag))
    if (!param) continue
    // llama-bench answers in lower case; `coerce` only accepts a select's own spelling, so the value is
    // matched to the parameter's options without regard to case and stored the way that parameter writes it.
    const named = typeof value === 'string' ? param.options?.find((o) => o.toLowerCase() === value.toLowerCase()) : undefined
    if (typeof value === 'string' && param.options?.length && !named) continue
    out.push({ key: param.key, label: param.label, value: named ?? value })
  }
  return out
}

function pickOf(run: BenchRun, result: BenchResult): BenchPick {
  const reliable = result.tokensPerSecond === null ? null : Math.round((result.tokensPerSecond - (result.stddev ?? 0)) * 10) / 10
  return {
    runId: run.id,
    at: run.startedAt,
    test: result.test,
    tokensPerSecond: result.tokensPerSecond,
    stddev: result.stddev,
    reliable,
    repetitions: run.axes.repetitions ?? null,
    gpuLayers: result.gpuLayers,
    flashAttn: result.flashAttn,
    cacheTypeK: result.cacheTypeK,
    cacheTypeV: result.cacheTypeV,
    batch: result.batch,
    ubatch: result.ubatch,
    threads: result.threads,
    depth: result.depth,
    settings: []
  }
}

function better(a: BenchPick | null, b: BenchPick): BenchPick {
  if (!a) return b
  const x = a.reliable ?? a.tokensPerSecond ?? -1
  const y = b.reliable ?? b.tokensPerSecond ?? -1
  return y > x ? b : a
}

/** Chat evidence for the same model: the group of real replies with the most turns behind it. */
function chatFor(modelId: string, models: ModelStats[]): BenchBest['chat'] {
  const mine = models.filter((m) => m.modelId === modelId)
  if (!mine.length) return null
  const best = mine.reduce((a, b) => (b.turns > a.turns ? b : a))
  return { genPerSecond: best.genPerSecond, promptPerSecond: best.promptPerSecond, turns: best.turns, gpuLayers: best.gpuLayers, contextSize: best.contextSize }
}

function noteFor(writing: BenchPick | null, chat: BenchBest['chat']): string | null {
  if (!writing) return null
  if (!chat) return 'These settings have never been chatted with, so there is nothing to compare them against yet.'
  if (writing.gpuLayers !== null && chat.gpuLayers !== null && writing.gpuLayers !== chat.gpuLayers)
    return `The benchmark's best used ${writing.gpuLayers} GPU layers; your replies were measured at ${chat.gpuLayers}.`
  if (writing.tokensPerSecond !== null && chat.genPerSecond !== null && chat.genPerSecond < writing.tokensPerSecond * 0.6)
    return `Real replies ran at ${chat.genPerSecond.toFixed(1)} tok/s, well under the ${writing.tokensPerSecond.toFixed(1)} tok/s this benchmark measured. A chat carries a full prompt and tools, which a benchmark does not.`
  return null
}

/**
 * Per model, the fastest benchmarked settings for writing and for reading, with the real replies beside
 * them. The winner is chosen on the average minus its standard deviation, so a single lucky run cannot take
 * it from a steadier one.
 */
export async function benchBest(models: ModelStats[], params: ParamDef[]): Promise<BenchBest[]> {
  const build = serverVersion()
  const machine = await machineKeyOf()
  const byModel = new Map<string, BenchRun[]>()
  for (const run of listRuns()) byModel.set(run.modelId, [...(byModel.get(run.modelId) ?? []), run])

  const out: BenchBest[] = []
  for (const [modelId, runs] of byModel) {
    const fresh = runs.filter((r) => !isStale(r, build, machine))
    let writing: BenchPick | null = null
    let reading: BenchPick | null = null
    for (const run of fresh) {
      for (const result of run.results) {
        const kind = benchTestKind(result)
        if (result.tokensPerSecond === null) continue
        if (kind === 'writing') writing = better(writing, pickOf(run, result))
        else if (kind === 'reading') reading = better(reading, pickOf(run, result))
      }
    }
    for (const pick of [writing, reading]) {
      if (!pick) continue
      const run = fresh.find((r) => r.id === pick.runId)
      const result = run?.results.find((r) => r.tokensPerSecond === pick.tokensPerSecond && r.test === pick.test)
      if (result) pick.settings = settingsOf(result, params)
    }
    const chat = chatFor(modelId, models)
    out.push({
      modelId,
      modelName: runs[runs.length - 1].modelName,
      runs: runs.length,
      stale: runs.length - fresh.length,
      writing,
      reading,
      chat,
      note: noteFor(writing, chat)
    })
  }
  return out.sort((a, b) => (b.writing?.at ?? 0) - (a.writing?.at ?? 0))
}
