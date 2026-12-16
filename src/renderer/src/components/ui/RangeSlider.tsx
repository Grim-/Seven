import { useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface RangeSliderProps {
  label: string
  hint?: string
  min: number
  max: number
  step?: number
  value: [number, number]
  defaultValue?: [number, number]
  unit?: string
  onChange: (next: [number, number]) => void
  className?: string
}

function snap(v: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, v))
  const snapped = Math.round((clamped - min) / step) * step + min
  const decimals = step < 1 ? Math.min(4, String(step).split('.')[1]?.length ?? 2) : 0
  return Number(Math.max(min, Math.min(max, snapped)).toFixed(decimals))
}

/**
 * Rich Dual-Thumb Bounded Min/Max Range Slider for Seven.
 * - Single sculpted track with illuminated active span between `min` and `max` thumbs.
 * - Shows subtle default-value tick markers on the track + 1-click Reset-to-Default when modified.
 * - Drag either thumb, drag the active span between them to shift the whole window, or edit numbers directly.
 */
export function RangeSlider({
  label,
  hint,
  min,
  max,
  step = 1,
  value,
  defaultValue,
  unit = '',
  onChange,
  className
}: RangeSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<'lo' | 'hi' | 'span' | null>(null)

  const span = Math.max(step, max - min)
  const [lo, hi] = value
  /** Where a value sits on the track: only the drawing is held to the track, never the value. */
  const pctOf = (v: number) => ((Math.max(min, Math.min(max, v)) - min) / span) * 100
  const loPct = pctOf(Math.min(lo, hi))
  const hiPct = pctOf(Math.max(lo, hi))

  const isModified =
    defaultValue !== undefined &&
    (Math.abs(lo - defaultValue[0]) > step * 0.01 || Math.abs(hi - defaultValue[1]) > step * 0.01)

  const valueFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return lo
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    return snap(min + ratio * span, min, max, step)
  }

  const startThumbDrag = (which: 'lo' | 'hi', e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(which)
    const onMove = (ev: PointerEvent) => {
      const next = valueFromClientX(ev.clientX)
      if (which === 'lo') onChange([Math.min(next, hi), hi])
      else onChange([lo, Math.max(next, lo)])
    }
    const onUp = () => {
      setDragging(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startSpanDrag = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging('span')
    const startX = e.clientX
    const origLo = lo
    const origHi = hi
    const width = origHi - origLo
    const rect = trackRef.current?.getBoundingClientRect()
    const trackW = Math.max(1, rect?.width ?? 1)

    const onMove = (ev: PointerEvent) => {
      const deltaVal = ((ev.clientX - startX) / trackW) * span
      const rawLo = snap(origLo + deltaVal, min, max - width, step)
      const nextHi = snap(rawLo + width, rawLo, max, step)
      onChange([rawLo, nextHi])
    }
    const onUp = () => {
      setDragging(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handleTrackClick = (e: React.MouseEvent) => {
    const clicked = valueFromClientX(e.clientX)
    const distLo = Math.abs(clicked - lo)
    const distHi = Math.abs(clicked - hi)
    if (distLo <= distHi) onChange([Math.min(clicked, hi), hi])
    else onChange([lo, Math.max(clicked, lo)])
  }

  const defLoPct = defaultValue ? pctOf(defaultValue[0]) : null
  const defHiPct = defaultValue ? pctOf(defaultValue[1]) : null

  return (
    <div className={cn('flex flex-col gap-1.5 font-ui select-none', className)} title={hint}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-label text-[10px] font-bold caps-8 text-dim">{label}</span>
        <div className="flex shrink-0 items-center gap-1 font-data text-[10.5px]">
          <input
            type="number"
            value={lo}
            min={min}
            max={hi}
            step={step}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange([n, hi])
            }}
            className="h-5 w-11 border border-line/50 tone-well-80 px-1 text-center text-[10.5px] text-ink focus:border-accent focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="text-faint">–</span>
          <input
            type="number"
            value={hi}
            min={lo}
            max={max}
            step={step}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange([lo, n])
            }}
            className="h-5 w-11 border border-line/50 tone-well-80 px-1 text-center text-[10.5px] text-ink focus:border-accent focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          {unit && <span className="text-[9.5px] text-faint">{unit}</span>}
          {isModified && defaultValue && (
            <button
              type="button"
              onClick={() => onChange([defaultValue[0], defaultValue[1]])}
              title={`Reset to default (${defaultValue[0]}–${defaultValue[1]})`}
              className="ml-0.5 flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Sculpted Dual-Thumb Track */}
      <div
        ref={trackRef}
        onClick={handleTrackClick}
        onDoubleClick={() => defaultValue && onChange([defaultValue[0], defaultValue[1]])}
        className="relative flex h-5 cursor-pointer items-center"
      >
        <div className="relative h-1.5 w-full border border-line/50 tone-well-80">
          {/* Default range tick markers */}
          {defLoPct !== null && (
            <span
              aria-hidden
              style={{ left: `${defLoPct}%` }}
              className="pointer-events-none absolute -top-1 h-3 w-px bg-dim/50"
            />
          )}
          {defHiPct !== null && (
            <span
              aria-hidden
              style={{ left: `${defHiPct}%` }}
              className="pointer-events-none absolute -top-1 h-3 w-px bg-dim/50"
            />
          )}

          {/* Illuminated draggable span between min & max */}
          <div
            onPointerDown={startSpanDrag}
            style={{ left: `${loPct}%`, width: `${Math.max(0, hiPct - loPct)}%` }}
            title="Drag range window"
            className={cn(
              'absolute inset-y-0 bg-accent/80 transition-colors cursor-grab active:cursor-grabbing',
              dragging === 'span' && 'bg-accent'
            )}
          />
        </div>

        {/* Lower Thumb */}
        <div
          role="slider"
          aria-label={`${label} minimum`}
          aria-valuemin={min}
          aria-valuemax={hi}
          aria-valuenow={lo}
          onPointerDown={(e) => startThumbDrag('lo', e)}
          style={{ left: `${loPct}%` }}
          className={cn(
            'absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 border border-ink/80 bg-accent shadow-sm transition-transform cursor-ew-resize hover:scale-110',
            dragging === 'lo' && 'scale-115 ring-2 ring-accent/40'
          )}
        />

        {/* Upper Thumb */}
        <div
          role="slider"
          aria-label={`${label} maximum`}
          aria-valuemin={lo}
          aria-valuemax={max}
          aria-valuenow={hi}
          onPointerDown={(e) => startThumbDrag('hi', e)}
          style={{ left: `${hiPct}%` }}
          className={cn(
            'absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 border border-ink/80 bg-accent shadow-sm transition-transform cursor-ew-resize hover:scale-110',
            dragging === 'hi' && 'scale-115 ring-2 ring-accent/40'
          )}
        />
      </div>
    </div>
  )
}
