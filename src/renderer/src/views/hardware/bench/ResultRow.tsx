import type { BenchAxisDef } from '@shared/bench'
import type { BenchResult } from '@shared/types'
import { SegmentBar, TraitChips, type MenuEvent } from '../../../components/ui'
import { cn } from '../../../lib/cn'
import { settingChips, speed } from './format'

/** One test: what made it different from its neighbours, and how fast it went against the fastest of them. */
export function ResultRow({ result, varied, fastest, best, onMenu }: { result: BenchResult; varied: BenchAxisDef[]; fastest: number; best: boolean; onMenu: (e: MenuEvent) => void }) {
  const share = result.tokensPerSecond !== null && fastest > 0 ? result.tokensPerSecond / fastest : null
  return (
    <div
      onContextMenu={onMenu}
      className={cn('grid grid-cols-[minmax(0,1fr)_minmax(5rem,11rem)_8rem] items-center gap-3 border-l-2 px-2 py-1.5 hover:bg-ink/[0.03] phone:grid-cols-[minmax(0,1fr)_6.5rem]', best ? 'border-l-accent' : 'border-l-transparent')}
    >
      <span className="min-w-0">{varied.length ? <TraitChips traits={settingChips(result, varied, best ? 'ok' : 'idle')} /> : <span className="font-ui text-[12px] text-dim">{result.test ?? '—'}</span>}</span>
      <SegmentBar value={share} segments={16} thin className="phone:hidden" />
      <span className="text-right font-data tabular-nums" title={result.stddev !== null ? `± ${result.stddev.toFixed(2)} tok/s` : undefined}>
        <span className={cn('text-[13px]', best ? 'text-accent' : 'text-ink')}>{speed(result.tokensPerSecond)}</span>
        {result.stddev !== null && <span className="text-[11px] text-faint"> ±{result.stddev.toFixed(1)}</span>}
        <span className="text-[11px] text-faint"> tok/s</span>
      </span>
    </div>
  )
}
