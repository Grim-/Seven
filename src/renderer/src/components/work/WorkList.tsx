import type { WorkItem } from '@shared/work'
import { useNow } from '../../lib/useNow'
import { WorkRow } from './WorkRow'

/** Every piece of work shown, newest first, with how long each has run (counted only while something runs). */
export function WorkList({ items }: { items: readonly WorkItem[] }) {
  const now = useNow(1000, items.some((item) => item.state === 'running'))
  if (!items.length) return <div className="px-3 py-2.5 text-[12px] text-faint">Nothing running.</div>
  return (
    <div className="flex flex-col divide-y divide-line/30">
      {[...items].reverse().map((item) => (
        <WorkRow key={item.id} item={item} now={now} />
      ))}
    </div>
  )
}
