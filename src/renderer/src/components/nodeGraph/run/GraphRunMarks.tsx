import { Check, Dot, X, type LucideIcon } from 'lucide-react'
import type { GraphRunStatus, GraphRunView } from '@shared/graphTypes'
import { cn } from '../../../lib/cn'
import type { Point2D } from '../../canvasEditor'

type NodeRun = NonNullable<ReturnType<GraphRunView['nodes']['get']>>
type WireRun = NonNullable<ReturnType<GraphRunView['wires']['get']>>

/** How each outcome of a step looks, on its node and in the results. */
export const RUN_LOOK: Record<GraphRunStatus, { icon: LucideIcon; text: string; badge: string }> = {
  pass: { icon: Check, text: 'text-ok', badge: 'bg-ok/20 text-ok' },
  fail: { icon: X, text: 'text-alert', badge: 'bg-alert/20 text-alert' },
  info: { icon: Dot, text: 'text-dim', badge: 'bg-ok/10 text-dim' }
}

/** How a node went in the run shown on its board: hover for what it said. */
export function GraphRunBadge({ went }: { went: NodeRun }) {
  const { icon: Icon, badge } = RUN_LOOK[went.status]
  return (
    <span title={went.said.join('\n') || undefined} className={cn('inline-flex h-4 shrink-0 items-center gap-0.5 px-0.5 font-data text-[9.5px] font-bold', badge)}>
      <Icon className="h-3 w-3" />
      {went.times > 1 && <span className="pr-0.5">×{went.times}</span>}
    </span>
  )
}

/** What a wire carried in the run, or how often it was followed, just above its middle. In full while the wire is hovered. */
export function GraphRunWireText({ went, at, full }: { went: WireRun; at: Point2D; full: boolean }) {
  const text = went.text ?? (went.times > 1 ? `×${went.times}` : null)
  if (text === null) return null
  return (
    <div
      style={{ left: at.x, top: at.y - 12 }}
      className={cn(
        'shell-slate pointer-events-none absolute -translate-x-1/2 -translate-y-full px-1.5 py-0.5 font-data text-[10px] font-semibold text-ink shadow-md',
        full ? 'z-50 max-w-80 whitespace-pre-wrap break-words' : 'max-w-32 truncate'
      )}
    >
      {text}
    </div>
  )
}
