import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { evalMathExpr } from '@shared/mathExpr'
import { cn } from '../../lib/cn'

export interface ScrubNumberProps {
  value: number
  onChange: (next: number) => void
  min: number
  max: number
  step?: number
  label?: string
  unit?: string
  defaultValue?: number
  title?: string
  /** Only fire `onChange` when the drag finishes (pointer up) instead of mid-drag. */
  commitOnRelease?: boolean
  className?: string
}

const SCRUB_PX_FOR_FULL_RANGE = 260

function decimalsOf(step: number): number {
  const text = String(step)
  const dot = text.indexOf('.')
  return dot < 0 ? 0 : text.length - dot - 1
}

export function ScrubNumber({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  unit,
  defaultValue,
  title,
  commitOnRelease = false,
  className
}: ScrubNumberProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [live, setLive] = useState(value)
  const liveRef = useRef(live)
  liveRef.current = live
  const latestOnChange = useRef(onChange)
  latestOnChange.current = onChange
  const pendingRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const drag = useRef<{ lastX: number; raw: number; moved: boolean; startX: number } | null>(null)
  const decimals = decimalsOf(step)

  useEffect(() => {
    if (!drag.current && timerRef.current === null) setLive(value)
  }, [value])

  const flush = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (pendingRef.current !== null) {
      const next = pendingRef.current
      pendingRef.current = null
      latestOnChange.current(next)
    }
  }

  useEffect(() => flush, [])

  /** Typed, stepped and reset values are kept exactly (only float noise like 0.30000000000000004 is tidied). */
  const tidy = (n: number): number => Number(n.toPrecision(12))
  const commit = (n: number) => {
    if (!Number.isFinite(n)) return
    const next = tidy(n)
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    pendingRef.current = null
    setLive(next)
    if (next !== value) latestOnChange.current(next)
  }
  const schedule = (n: number, fineStep = false) => {
    if (!Number.isFinite(n)) return
    const activeStep = fineStep ? step * 0.1 : step
    const activeDecimals = decimalsOf(activeStep)
    const next = Number((Math.round((n - min) / activeStep) * activeStep + min).toFixed(activeDecimals))
    if (next === liveRef.current) return
    setLive(next)
    pendingRef.current = next
    if (commitOnRelease) return
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      const v = pendingRef.current
      pendingRef.current = null
      if (v !== null) latestOnChange.current(v)
    }, 65)
  }

  const pct = max > min ? ((Math.min(max, Math.max(min, live)) - min) / (max - min)) * 100 : 0
  const canReset = defaultValue !== undefined && tidy(defaultValue) !== tidy(live)
  const shown = (n: number) => (tidy(n) === Number(n.toFixed(decimals)) ? n.toFixed(decimals) : String(tidy(n)))

  const beginEdit = () => {
    setDraft(shown(liveRef.current))
    setEditing(true)
  }
  const finishEdit = (save: boolean) => {
    if (save) commit(evalMathExpr(draft))
    setEditing(false)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    if (editing || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { lastX: e.clientX, startX: e.clientX, raw: liveRef.current, moved: false }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.abs(e.clientX - d.startX) < 3) return
    const deltaPx = e.clientX - d.lastX
    d.lastX = e.clientX
    d.moved = true
    const mult = e.shiftKey ? 0.1 : e.altKey ? 4 : 1
    const rate = ((max - min) / SCRUB_PX_FOR_FULL_RANGE) * mult
    d.raw += deltaPx * rate
    schedule(d.raw, e.shiftKey)
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (d?.moved) flush()
    else if (d) beginEdit()
  }

  const keyStep = (e: KeyboardEvent): number => step * (e.shiftKey ? 10 : 1) * (e.altKey ? 0.1 : 1)
  const KEY_ACTIONS: Record<string, (e: KeyboardEvent) => void> = {
    ArrowUp: (e) => commit(liveRef.current + keyStep(e)),
    ArrowRight: (e) => commit(liveRef.current + keyStep(e)),
    ArrowDown: (e) => commit(liveRef.current - keyStep(e)),
    ArrowLeft: (e) => commit(liveRef.current - keyStep(e)),
    Home: () => commit(min),
    End: () => commit(max),
    Enter: () => beginEdit(),
    Delete: () => defaultValue !== undefined && commit(defaultValue)
  }

  return (
    <div
      role="spinbutton"
      tabIndex={editing ? -1 : 0}
      aria-label={label}
      aria-valuenow={live}
      aria-valuemin={min}
      aria-valuemax={max}
      title={title ?? label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null
        flush()
      }}
      onKeyDown={(e) => {
        if (editing) return
        const act = KEY_ACTIONS[e.key]
        if (!act) return
        e.preventDefault()
        act(e)
      }}
      className={cn(
        // The value sits in the middle, or as near it as a long label lets it, and always clear of the arrow at each end.
        'group relative grid h-7 min-w-0 select-none grid-cols-[minmax(max-content,1fr)_auto_minmax(1rem,1fr)] items-center overflow-hidden border border-line/50 tone-well-70 outline-none focus-visible:border-accent',
        editing ? 'cursor-text border-accent' : 'cursor-ew-resize hover:border-line',
        className
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 border-r-2 border-accent/80 bg-accent/15"
        style={{ width: `${pct}%` }}
      />
      {!editing && (
        <span className="absolute inset-y-0 left-0 z-[2] flex items-center tone-well-90 opacity-0 pointer-events-none transition-opacity group-hover:pointer-events-auto group-hover:opacity-100">
          <button
            type="button"
            tabIndex={-1}
            title={`Decrease by ${step} (Shift = fine)`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              commit(liveRef.current - step * (e.shiftKey ? 0.1 : 1))
            }}
            className="flex h-full w-4 items-center justify-center text-dim hover:bg-accent/20 hover:text-accent cursor-pointer"
          >
            <ChevronLeft className="h-3 w-3" />
          </button>
          {canReset && (
            <button
              type="button"
              tabIndex={-1}
              title={`Reset to ${defaultValue}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                commit(defaultValue as number)
              }}
              className="flex h-full w-4 items-center justify-center text-dim hover:bg-accent/20 hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </span>
      )}
      {label ? (
        <span className="relative z-[1] truncate pl-1.5 pr-1 font-label text-[9px] caps-8 text-dim">{label}</span>
      ) : (
        <span aria-hidden className="w-4" />
      )}
      {editing ? (
        <input
          autoFocus
          size={Math.max(4, draft.length)}
          value={draft}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => finishEdit(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') finishEdit(true)
            if (e.key === 'Escape') finishEdit(false)
          }}
          className="relative z-[1] h-full min-w-0 bg-transparent text-center font-data text-[11.5px] text-ink outline-none"
        />
      ) : (
        <span className="relative z-[1] flex items-baseline gap-0.5 font-data text-[11.5px] text-ink">
          {shown(live)}
          {unit && <span className="text-[9.5px] text-faint">{unit}</span>}
        </span>
      )}
      {!editing && (
        <button
          type="button"
          tabIndex={-1}
          title={`Increase by ${step} (Shift = fine)`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            commit(liveRef.current + step * (e.shiftKey ? 0.1 : 1))
          }}
          className="absolute inset-y-0 right-0 z-[2] flex w-4 items-center justify-center tone-well-90 text-dim opacity-0 pointer-events-none transition-opacity hover:bg-accent/20 hover:text-accent group-hover:pointer-events-auto group-hover:opacity-100 cursor-pointer"
        >
          <ChevronRight className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
