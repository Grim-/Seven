import { useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import { Activity } from 'lucide-react'
import { useNow } from '../../lib/useNow'
import { FLOAT_PANEL, FloatLayer } from '../ui'
import { WorkList } from './WorkList'
import { WorkRow } from './WorkRow'
import { useShownWork } from './shownWork'

/**
 * The work on what a studio has open (`subjects`, its maps' ids), inline in its bar: the newest piece running, with its
 * bar and Cancel, and how many more; nothing when none runs. Clicking it lists all of it (finished and failed work too).
 */
export function StudioWork({ subjects }: { subjects: readonly string[] }) {
  const items = useShownWork((item) => item.subject !== null && subjects.includes(item.subject))
  const running = items.filter((item) => item.state === 'running')
  const now = useNow(1000, running.length > 0)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const latest = running[running.length - 1]
  if (!latest && !open) return null
  return (
    <div ref={box} className="flex min-w-0 max-w-[18rem] items-center gap-1.5 border border-line/45 tone-well-60 px-2 py-0.5">
      <button
        type="button"
        title="Work on this map"
        onClick={() => setOpen(!open)}
        onContextMenu={(e) => {
          e.preventDefault()
          setOpen(true)
        }}
        className="flex shrink-0 items-center gap-1 text-accent hover:text-ink"
      >
        <Activity className="h-3.5 w-3.5" />
        {running.length > 1 && <span className="font-data text-[10px]">{running.length}</span>}
      </button>
      {latest && (
        <div className="min-w-0 flex-1">
          <WorkRow item={latest} now={now} compact />
        </div>
      )}
      {open && (
        <FloatLayer
          anchor={box}
          onClose={() => setOpen(false)}
          side="bottom"
          align="end"
          className={cn(FLOAT_PANEL, 'overflow-y-auto max-h-[60vh] w-[22rem]')}
        >
          <WorkList items={items} />
        </FloatLayer>
      )}
    </div>
  )
}
