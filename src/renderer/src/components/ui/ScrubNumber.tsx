import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { RotateCcw } from 'lucide-react'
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
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null)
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

  /** Scrubbing moves in whole steps; min / max only set how far a drag travels, never a limit. */
  const snap = (n: number): number => Number((Math.round((n - min) / step) * step + min).toFixed(decimals))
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
  const schedule = (n: number) => {
    if (!Number.isFinite(n)) return
    const next = snap(n)
    if (next === liveRef.current) return
    setLive(next)
    pendingRef.current = next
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
    drag.current = { x: e.clientX, start: liveRef.current, moved: false }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) < 3) return
    d.moved = true
    const rate = ((max - min) / SCRUB_PX_FOR_FULL_RANGE) * (e.shiftKey ? 0.1 : 1)
    schedule(d.start + dx * rate)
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
      title={title ?? 'Drag to scrub (Shift = fine) · click to type a number or sum (64/2, 2*pi) · arrows step (Shift ×10, Alt ÷10)'}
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
        'group relative flex h-7 min-w-0 select-none items-center overflow-hidden border border-line/50 tone-well-70 outline-none focus-visible:border-accent',
        editing ? 'cursor-text border-accent' : 'cursor-ew-resize hover:border-line',
        className
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 border-r-2 border-accent/80 bg-accent/15"
        style={{ width: `${pct}%` }}
      />
      {label && (
        <span className="relative z-[1] shrink-0 truncate pl-2 pr-1 font-label text-[9px] caps-8 text-dim">{label}</span>
      )}
      {editing ? (
        <input
          autoFocus
          value={draft}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => finishEdit(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') finishEdit(true)
            if (e.key === 'Escape') finishEdit(false)
          }}
          className="relative z-[1] h-full min-w-0 flex-1 bg-transparent px-2 text-right font-data text-[11.5px] text-ink outline-none"
        />
      ) : (
        <span className="relative z-[1] ml-auto flex items-baseline gap-0.5 pr-2 font-data text-[11.5px] text-ink">
          {shown(live)}
          {unit && <span className="text-[9.5px] text-faint">{unit}</span>}
        </span>
      )}
      {canReset && !editing && (
        <button
          type="button"
          title={`Reset to ${defaultValue}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => commit(defaultValue as number)}
          className="relative z-[1] mr-1 hidden h-5 w-5 shrink-0 items-center justify-center text-dim hover:text-accent group-hover:flex cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
