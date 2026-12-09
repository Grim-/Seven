import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { StoryDialogueLine } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'

/**
 * Scene timeline: one segment per line (cue lines narrow and tinted, beat starts spaced apart). Click or drag across it
 * to scrub the live stage line by line; the chevrons step one line. Hover shows the line.
 */
export function SceneTimelineScrubber({
  lines,
  index,
  lineLabel,
  onIndex
}: {
  lines: readonly StoryDialogueLine[]
  /** The line shown on stage now, or null in the scene overview. */
  index: number | null
  lineLabel: (line: StoryDialogueLine, idx: number) => string
  onIndex: (idx: number) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const count = lines.length

  const indexAt = (clientX: number): number | null => {
    const track = trackRef.current
    if (!track) return null
    const segs = Array.from(track.querySelectorAll<HTMLElement>('[data-seg]'))
    for (let i = 0; i < segs.length; i += 1) {
      const r = segs[i].getBoundingClientRect()
      const next = segs[i + 1]?.getBoundingClientRect()
      if (clientX < (next ? (r.right + next.left) / 2 : Infinity)) return i
    }
    return segs.length ? segs.length - 1 : null
  }

  const scrubTo = (clientX: number) => {
    const i = indexAt(clientX)
    if (i !== null && i !== index) onIndex(i)
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    scrubTo(e.clientX)
  }

  const shown = hover ?? index
  const shownLine = shown !== null ? lines[shown] : undefined

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <button
        type="button"
        title="Previous line (← or ↑)"
        disabled={index === null || index <= 0}
        onClick={() => index !== null && onIndex(index - 1)}
        className="flex h-6 w-6 shrink-0 items-center justify-center border border-line/55 tone-well-70 text-dim hover:border-accent hover:text-accent disabled:opacity-35 disabled:cursor-default cursor-pointer"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div
          ref={trackRef}
          onPointerDown={onPointerDown}
          onPointerMove={(e) => {
            if (dragging) scrubTo(e.clientX)
            else setHover(indexAt(e.clientX))
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onPointerLeave={() => !dragging && setHover(null)}
          className={cn('flex h-6 min-w-0 items-stretch py-1.5 select-none', dragging ? 'cursor-grabbing' : 'cursor-pointer')}
        >
          {lines.map((l, i) => {
            const past = index !== null && i < index
            const now = i === index
            return (
              <span
                key={l.id || i}
                data-seg
                className={cn(
                  'min-w-[3px] border-r border-bg transition-colors',
                  l.cueOnly ? 'flex-[0.45]' : 'flex-1',
                  i > 0 && l.beatStart && 'ml-1.5',
                  now
                    ? 'bg-accent'
                    : l.cueOnly
                      ? past
                        ? 'bg-tint-cyan/60'
                        : 'bg-tint-cyan/25'
                      : past
                        ? 'bg-accent/40'
                        : 'bg-line/45',
                  hover === i && !now && 'bg-ink/50'
                )}
              />
            )
          })}
        </div>
        {shownLine && hover !== null && (
          <span className="pointer-events-none absolute left-1/2 top-full z-50 mt-1 max-w-[22rem] -translate-x-1/2 truncate border border-line/55 tone-panel-90 px-2 py-0.5 font-ui text-[10px] text-ink shadow-lg">
            <span className="font-data text-accent">{(hover ?? 0) + 1}</span> {lineLabel(shownLine, hover ?? 0)}
          </span>
        )}
      </div>
      <button
        type="button"
        title="Next line (→ or ↓)"
        disabled={index !== null && index >= count - 1}
        onClick={() => onIndex(index === null ? 0 : index + 1)}
        className="flex h-6 w-6 shrink-0 items-center justify-center border border-line/55 tone-well-70 text-dim hover:border-accent hover:text-accent disabled:opacity-35 disabled:cursor-default cursor-pointer"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
      <span className="w-12 shrink-0 text-right font-data text-[10px] text-dim">
        {index === null ? '—' : index + 1}/{count}
      </span>
    </div>
  )
}
