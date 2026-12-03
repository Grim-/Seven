import { useMemo } from 'react'
import { Trash2 } from 'lucide-react'
import { MODEL_KINDS, type MachineFacts, type ModelEntry } from '@shared/types'
import { BrowsePick, Button, EmptyState, Eyebrow, confirmDelete, type BrowseOption } from '../../../components/ui'
import { formatBytes } from '../../../lib/format'
import { failed } from '../../../lib/notify'
import { useViewPlace } from '../../../lib/viewPlace'
import { modelBytes, useModels } from '../../../store/models'
import { useMachineFacts } from '../useMachineFacts'
import { BenchComposer } from './BenchComposer'
import { BestCard } from './BestCard'
import { ModelFit } from './ModelFit'
import { RunCard } from './RunCard'
import { RunProgress } from './RunProgress'
import type { BenchContext } from './picked'
import { useBench, type Bench } from './useBench'
import { useBenchDraft } from './useBenchDraft'

const benchable = (m: ModelEntry) => !m.remote && (m.info ? MODEL_KINDS[m.info.kind].chats : true)

function ClearRuns({ bench }: { bench: Bench }) {
  if (!bench.runs.length) return null
  return (
    <Button variant="ghost" size="sm" icon={<Trash2 />} onClick={() => confirmDelete('Clear all runs', `Remove all ${bench.runs.length} benchmark runs, for every model?`, bench.clear, undefined, 'Clear')}>
      Clear all
    </Button>
  )
}

/** One model's bench: set up or watch a run on the left, what it measured on the right. */
function ModelBench({ bench, model, facts }: { bench: Bench; model: ModelEntry; facts: MachineFacts | null }) {
  const params = useModels((s) => s.params)
  const flags = bench.state?.flags ?? null
  const ctx: BenchContext = { params, model, facts, has: (flag) => !flags || flags.includes(flag) }
  const draft = useBenchDraft(ctx)
  const running = bench.state?.running ?? null
  const runs = bench.runs.filter((r) => r.modelId === model.id).sort((a, b) => b.startedAt - a.startedAt)
  const best = bench.best.find((b) => b.modelId === model.id)

  return (
    <div className="grid grid-cols-[minmax(22rem,30rem)_minmax(0,1fr)] items-start gap-3 tablet:grid-cols-1">
      <div className="flex min-w-0 flex-col gap-3">
        {running ? (
          <RunProgress run={running} log={bench.log} onStop={bench.stop} />
        ) : (
          <BenchComposer ctx={ctx} draft={draft} runs={runs} blockedBy={bench.state?.blockedBy ?? null} onUnload={bench.unload} onStart={() => bench.start(model.id, draft.axes)} />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {best && <BestCard best={best} />}
        {runs.length > 0 && (
          <div className="flex items-center gap-2">
            <Eyebrow>Runs</Eyebrow>
            <span className="font-data text-[11px] text-faint">{runs.length}</span>
            <span className="ml-auto">
              <ClearRuns bench={bench} />
            </span>
          </div>
        )}
        {runs.map((run) => (
          <RunCard key={run.id} run={run} onReuse={draft.setPicked} onRemove={() => void bench.remove(run.id).catch(failed('Could not remove that run'))} />
        ))}
        {!runs.length && <EmptyState title="Nothing measured yet">Pick what to compare and press Run.</EmptyState>}
      </div>
    </div>
  )
}

export function BenchTab() {
  const bench = useBench()
  const models = useModels((s) => s.list)
  const { facts } = useMachineFacts()
  const [modelId, setModelId] = useViewPlace<string | null>('hardware.benchModel', null)

  const local = useMemo(() => models.filter(benchable), [models])
  const chosen = local.find((m) => m.id === modelId) ?? null
  const options: BrowseOption[] = useMemo(() => {
    const measured = new Set(bench.runs.map((r) => r.modelId))
    return local.map((m) => ({ value: m.id, label: m.name, group: measured.has(m.id) ? 'Measured' : 'Not measured yet', note: formatBytes(modelBytes(m)) }))
  }, [local, bench.runs])

  if (bench.state && !bench.state.available)
    return (
      <EmptyState title="No llama-bench in this build">
        Looked in <span className="font-mono text-[12px]">{bench.state.folder ?? 'the install folder'}</span>. Activate a llama-server release that includes it.
      </EmptyState>
    )

  const running = bench.state?.running ?? null
  return (
    <div className="flex flex-col gap-3">
      <div className="panel-box flex flex-wrap items-center gap-4 p-3 phone:gap-2">
        <BrowsePick value={chosen?.id ?? null} options={options} placeholder="All models" onChange={setModelId} showGroup className="w-[min(24rem,100%)]" />
        {chosen && <ModelFit model={chosen} facts={facts} />}
      </div>

      {chosen ? (
        <ModelBench bench={bench} model={chosen} facts={facts} />
      ) : (
        <>
          {running && <RunProgress run={running} log={bench.log} onStop={bench.stop} />}
          {bench.best.length > 0 ? (
            <>
              <div className="flex items-center gap-2">
                <Eyebrow>Best per model</Eyebrow>
                <span className="ml-auto">
                  <ClearRuns bench={bench} />
                </span>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(26rem,1fr))] gap-3 phone:grid-cols-1">
                {bench.best.map((b) => (
                  <BestCard key={b.modelId} best={b} onOpen={() => setModelId(b.modelId)} />
                ))}
              </div>
            </>
          ) : (
            <EmptyState title="Nothing measured yet">Pick a model above to benchmark it.</EmptyState>
          )}
        </>
      )}
    </div>
  )
}
