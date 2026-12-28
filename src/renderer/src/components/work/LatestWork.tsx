import type { WorkItem } from '@shared/work'
import { useNow } from '../../lib/useNow'
import { useLatestWork } from './useLatestWork'
import { WorkRow } from './WorkRow'

/** The newest piece of work `pick` keeps as a `WorkRow` (running, or just ended), inside a screen of its own thing; nothing when there is none. */
export function LatestWork({ pick, compact = false, className }: { pick: (item: WorkItem) => boolean; compact?: boolean; className?: string }) {
  const item = useLatestWork(pick)
  const now = useNow(1000, item?.state === 'running')
  if (!item) return null
  return <WorkRow item={item} now={now} compact={compact} className={className} />
}
