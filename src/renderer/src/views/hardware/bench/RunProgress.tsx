import { Square } from 'lucide-react'
import type { BenchRun } from '@shared/types'
import { Button, Fold, LogBox, Panel, SegmentBar, TraitChips } from '../../../components/ui'
import { BENCH_AXES } from '@shared/bench'
import { formatDuration } from '../../../lib/format'
import { useNow } from '../../../lib/useNow'
import { benchProgress } from './benchProgress'
import { axisChip } from './format'

/** The run in progress: how far it has got, what it is comparing, and llama-bench's own output. */
export function RunProgress({ run, log, onStop }: { run: BenchRun; log: string[]; onStop: () => void }) {
  const now = useNow(1000)
  const progress = benchProgress(log)
  const swept = BENCH_AXES.flatMap((a) => ((run.axes[a.key] ?? []) as (string | number)[]).length ? [axisChip(a, ((run.axes[a.key] ?? []) as (string | number)[]).join(' / '), 'busy')] : [])
  return (
    <Panel
      title={`Measuring ${run.modelName}`}
      loading
      actions={
        <Button icon={<Square />} onClick={onStop} title="Stop the run; finished tests are kept">
          Stop
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2 font-ui text-[12px]">
            <span className="text-ink">{progress ? `Test ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : 'Starting'}</span>
            <span className="ml-auto font-data text-dim">{formatDuration((now - run.startedAt) / 1000)}</span>
          </div>
          <SegmentBar value={progress ? progress.done / progress.total : null} />
        </div>
        <TraitChips traits={swept} />
        <Fold label="Output" count={log.length} defaultOpen>
          <LogBox lines={log} empty="Waiting for llama-bench" />
        </Fold>
      </div>
    </Panel>
  )
}
