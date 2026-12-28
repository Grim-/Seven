import { Square } from 'lucide-react'
import type { BenchRun } from '@shared/types'
import { Button, Fold, LogBox, Panel, SegmentBar, TraitChips } from '../../../components/ui'
import { BENCH_AXES, BENCH_WORK_AREA } from '@shared/bench'
import { formatDuration } from '../../../lib/format'
import { useNow } from '../../../lib/useNow'
import { useLatestWork } from '../../../components/work/useLatestWork'
import { itemProgress } from '../../../components/work/shownWork'
import { axisChip } from './format'

/** The run in progress: how far it has got (its work), what it is comparing, and llama-bench's own output. */
export function RunProgress({ run, log, onStop }: { run: BenchRun; log: string[]; onStop: () => void }) {
  const now = useNow(1000)
  const work = useLatestWork((item) => item.area === BENCH_WORK_AREA && item.subject === run.id)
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
            <span className="text-ink">{work?.total ? `Test ${Math.min(work.done + 1, work.total)} of ${work.total}` : 'Starting'}</span>
            <span className="ml-auto font-data text-dim">{formatDuration((now - run.startedAt) / 1000)}</span>
          </div>
          <SegmentBar value={work ? itemProgress(work) : null} />
        </div>
        <TraitChips traits={swept} />
        <Fold label="Output" count={log.length} defaultOpen>
          <LogBox lines={log} empty="Waiting for llama-bench" />
        </Fold>
      </div>
    </Panel>
  )
}
