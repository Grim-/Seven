import type { WorkItem } from '@shared/work'
import { cn } from '../../lib/cn'
import { formatDuration } from '../../lib/format'
import { IconActions, openMenu, SegmentBar } from '../ui'
import { itemProgress, workAmount, workRan } from './shownWork'
import { workActions } from './workActions'

/** What each way work ends says beside it. */
const ENDED: Record<Exclude<WorkItem['state'], 'running'>, { text: string; tone: string }> = {
  done: { text: 'Done', tone: 'text-accent' },
  failed: { text: 'Failed', tone: 'text-alert' },
  cancelled: { text: 'Stopped', tone: 'text-dim' }
}

/**
 * One piece of work: its label and area, a bar of how far it got (looping when it can't count), how much and what it
 * is doing now, how long it has run, and its actions (`workActions`) as buttons and on right-click.
 */
export function WorkRow({ item, now, compact = false, className }: { item: WorkItem; now: number; compact?: boolean; className?: string }) {
  const running = item.state === 'running'
  const ended = running ? null : ENDED[item.state]
  const actions = workActions(item)
  const detail = [workAmount(item), item.phase, formatDuration(workRan(item, now) / 1000)].filter(Boolean).join(' · ')
  return (
    <div className={cn('flex flex-col gap-1 px-3 py-2', compact && 'px-0 py-0', className)} onContextMenu={(e) => openMenu(e, item.label, actions)}>
      <div className="flex items-center gap-2">
        {!compact && <span className="shrink-0 font-label text-[9.5px] caps-8 text-faint">{item.area}</span>}
        <span className="min-w-0 flex-1 truncate font-ui text-[12px] text-ink" title={item.label}>
          {item.label}
        </span>
        {ended && <span className={cn('shrink-0 font-label text-[10px] caps-5', ended.tone)}>{ended.text}</span>}
        <IconActions items={actions} className="shrink-0 touch:gap-1" />
      </div>
      {running && <SegmentBar value={itemProgress(item)} thin={compact} />}
      {!compact && <div className="truncate font-data text-[10.5px] text-dim">{detail}</div>}
      {item.state === 'failed' && (
        <span className="truncate text-[11px] text-alert" title={item.error ?? undefined}>
          {item.error}
        </span>
      )}
    </div>
  )
}
