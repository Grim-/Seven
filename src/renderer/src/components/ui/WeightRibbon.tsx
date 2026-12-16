import { RotateCcw } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface WeightRibbonItem {
  id: string
  label?: string
  weight: number
  hint?: string
}

const SEGMENT_TONES = [
  'bg-accent',
  'bg-tint-cyan',
  'bg-ok',
  'bg-tint-amber',
  'bg-secondary',
  'bg-alert'
] as const

/**
 * Proportional Multi-Segment Weight Ribbon (replaces clunky box grids of +/- steppers).
 * - Single horizontal proportional bar showing exact live share (%) of each active item.
 * - Click a chip to increment (+1), right-click or Alt+Click to decrement (-1), wheel over a chip to scrub!
 */
export function WeightRibbon({
  label,
  items,
  maxWeight = 10,
  onChange,
  onReset,
  className
}: {
  label?: string
  items: readonly WeightRibbonItem[]
  maxWeight?: number
  onChange: (id: string, nextWeight: number) => void
  onReset?: () => void
  className?: string
}) {
  const total = items.reduce((sum, it) => sum + Math.max(0, it.weight), 0)

  const stepItem = (it: WeightRibbonItem, delta: number) => {
    const next = Math.max(0, Math.min(maxWeight, Math.round(it.weight + delta)))
    if (next !== it.weight) onChange(it.id, next)
  }

  return (
    <div className={cn('flex flex-col gap-1.5 font-ui select-none', className)}>
      <div className="flex items-center justify-between gap-2">
        {label ? <span className="font-label text-[9.5px] font-bold caps-8 text-dim">{label}</span> : <span />}
        <div className="flex items-center gap-1.5">
          <span className="text-[9.5px] text-faint">Click + · Right-click − · Wheel</span>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              title="Reset weights to default"
              className="text-dim hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Live Proportional Ribbon Bar */}
      <div className="flex h-2 w-full overflow-hidden border border-line/50 tone-well-80">
        {total > 0 ? (
          items.map((it, idx) => {
            if (it.weight <= 0) return null
            const pct = (it.weight / total) * 100
            return (
              <div
                key={it.id}
                style={{ width: `${pct}%` }}
                title={`${it.label}: ${Math.round(pct)}% (weight ${it.weight})`}
                className={cn('h-full transition-[width] duration-150', SEGMENT_TONES[idx % SEGMENT_TONES.length])}
              />
            )
          })
        ) : (
          <div className="h-full w-full bg-line/20" />
        )}
      </div>

      {/* Interactive Compact Inline Chips */}
      <div className="flex flex-wrap gap-1">
        {items.map((it, idx) => {
          const pct = total > 0 ? Math.round((it.weight / total) * 100) : 0
          const active = it.weight > 0
          return (
            <button
              key={it.id}
              type="button"
              title={it.hint ? `${it.hint} · Click +1, Right-click −1` : 'Click +1 · Right-click −1 · Scroll to adjust'}
              onClick={(e) => stepItem(it, e.altKey ? -1 : 1)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                stepItem(it, -1)
              }}
              onWheel={(e) => {
                e.stopPropagation()
                stepItem(it, e.deltaY < 0 ? 1 : -1)
              }}
              className={cn(
                'inline-flex h-6 items-center gap-1.5 border px-2 text-[10.5px] font-semibold transition-colors cursor-pointer',
                active
                  ? 'border-line/70 tone-panel-80 text-ink hover:border-accent'
                  : 'border-line/35 tone-well-40 text-faint hover:border-line hover:text-dim'
              )}
            >
              <span
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  active ? SEGMENT_TONES[idx % SEGMENT_TONES.length] : 'bg-line/40'
                )}
              />
              <span>{it.label}</span>
              <span className="font-data text-[9.5px] text-dim">{active ? `${pct}%` : 'off'}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
