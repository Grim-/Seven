import { Play, RotateCcw } from 'lucide-react'
import type { BenchRun } from '@shared/types'
import { BENCH_AXES, BENCH_GROUPS, benchCombinations, benchTests } from '@shared/bench'
import { AlertBox, Button, Eyebrow, NumberField, Panel, StatusBadge } from '../../../components/ui'
import { formatBytes, formatDuration } from '../../../lib/format'
import { modelBytes } from '../../../store/models'
import { AxisGroup } from './AxisGroup'
import { DEFAULT_REPETITIONS, secondsPerRep } from './format'
import { pickedFits, type BenchContext } from './picked'
import { BENCH_SWEEPS, sweepValues } from './sweeps'
import type { BenchDraft } from './useBenchDraft'

interface Props {
  ctx: BenchContext
  draft: BenchDraft
  runs: BenchRun[]
  blockedBy: string | null
  onUnload: () => void
  onStart: () => void
}

/** Setting up a run: start from the model's own settings, pick what to compare, see what it will cost. */
export function BenchComposer({ ctx, draft, runs, blockedBy, onUnload, onStart }: Props) {
  const { picked, axes } = draft
  const reps = draft.repetitions ?? DEFAULT_REPETITIONS
  const combos = benchCombinations(axes)
  const tests = benchTests(axes)
  const perRep = secondsPerRep(runs)
  const fitting = pickedFits(picked)

  const size = modelBytes(ctx.model)
  const gpu = ctx.facts?.gpus?.[0]?.memoryBytes ?? null
  const allOnGpu = !fitting && !picked.gpuLayers?.length
  const wontFit = Boolean(gpu && allOnGpu && size > gpu)

  const sweeps = BENCH_SWEEPS.flatMap((s) => {
    const values = sweepValues(s, ctx)
    return values ? [{ ...s, values }] : []
  })
  const layerSweep = sweeps.find((s) => s.axes.some((k) => BENCH_AXES.find((a) => a.key === k)?.fitOverrides))
  const fitSweep = sweeps.find((s) => s.axes.some((k) => BENCH_AXES.find((a) => a.key === k)?.fits))

  const cost = [combos > 1 ? `${combos} combinations` : null, `${tests * reps} measurements`, perRep ? `about ${formatDuration(tests * reps * perRep)}` : null].filter(Boolean).join(' · ')
  const canRun = draft.ready && !blockedBy

  return (
    <div
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && canRun) {
          e.preventDefault()
          onStart()
        }
      }}
    >
      <Panel title="New run" loading={!draft.ready} actions={<Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={draft.reset} title="Back to this model's saved settings">My settings</Button>}>
        <div className="flex flex-col gap-4">
          {sweeps.length > 0 && (
            <section className="flex flex-col gap-2">
              <Eyebrow>Compare</Eyebrow>
              <div className="flex flex-wrap gap-1.5">
                {sweeps.map((s) => (
                  <Button key={s.label} size="sm" title={s.hint} onClick={() => draft.apply(s.values)}>
                    {s.label}
                  </Button>
                ))}
              </div>
            </section>
          )}

          {BENCH_GROUPS.map((g) => (
            <AxisGroup key={g.key} group={g} axes={BENCH_AXES.filter((a) => a.group === g.key && ctx.has(a.flag))} ctx={ctx} draft={draft} />
          ))}

          {wontFit && (
            <AlertBox>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1">
                  All layers on the GPU: {formatBytes(size)} won't fit in {formatBytes(gpu ?? 0)}.
                </span>
                {fitSweep && (
                  <Button size="sm" onClick={() => draft.apply(fitSweep.values)}>
                    Fit to memory
                  </Button>
                )}
                {layerSweep && (
                  <Button size="sm" onClick={() => draft.apply(layerSweep.values)}>
                    Compare layers
                  </Button>
                )}
              </div>
            </AlertBox>
          )}
        </div>

        <footer className="mt-4 flex flex-wrap items-center gap-3 border-t border-line/50 pt-3">
          <label className="flex items-center gap-2" title="Times each test is repeated and averaged">
            <span className="type-label text-dim">Repeats</span>
            <NumberField value={draft.repetitions ?? undefined} allowEmpty placeholder={String(DEFAULT_REPETITIONS)} onChange={(n) => draft.setRepetitions(n ?? null)} className="w-16" />
          </label>
          <span className="font-ui text-[12px] text-dim">{cost}</span>
          <span className="ml-auto flex items-center gap-2">
            {blockedBy ? (
              <>
                <StatusBadge tone="warn" title="A benchmark loads the model itself">
                  {blockedBy} loaded
                </StatusBadge>
                <Button onClick={onUnload}>Unload</Button>
              </>
            ) : (
              <Button variant="primary" icon={<Play />} disabled={!canRun} onClick={onStart} title="Run (Ctrl+Enter)">
                Run
              </Button>
            )}
          </span>
        </footer>
      </Panel>
    </div>
  )
}
