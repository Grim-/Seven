import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { ArrowLeftRight, Plus, Spline, Trash2 } from 'lucide-react'
import type { CurveStop } from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { Button } from './Button'
import { ScrubNumber } from './ScrubNumber'
import { openMenu, type MenuItem } from './ContextMenu'
import { pointIn, useStopDrag } from './useStopDrag'

export interface CurvePreset {
  label: string
  stops: CurveStop[]
}

const round = (n: number, places = 3) => Math.round(n * 10 ** places) / 10 ** places

/** The values a curve is drawn between: `min`–`max`, widened to take in any point outside it. */
export function curveSpan(stops: readonly CurveStop[], min: number, max: number): { lo: number; hi: number } {
  const lo = Math.min(min, ...stops.map((s) => s.value))
  const hi = Math.max(max, ...stops.map((s) => s.value))
  return { lo, hi: hi > lo ? hi : lo + 1 }
}

/** The curve as an SVG path over a 100 × 100 box (left = 0, right = 1, top = `hi`). */
export function curvePath(stops: readonly CurveStop[], lo: number, hi: number): string {
  const sorted = [...stops].sort((a, b) => a.t - b.t)
  if (!sorted.length) return ''
  const y = (v: number) => round((1 - (v - lo) / (hi - lo)) * 100, 2)
  const points = [{ t: 0, value: sorted[0].value }, ...sorted, { t: 1, value: sorted[sorted.length - 1].value }]
  return points.map((p, i) => `${i ? 'L' : 'M'}${round(p.t * 100, 2)} ${y(p.value)}`).join(' ')
}

/**
 * A number over a lifetime (`t` 0–1): drag points, click the box to add one there, arrows nudge
 * (Shift for more), Delete removes; right-click a point or the box for the same actions and the presets.
 * `min`–`max` only set the box's span; a typed value outside it is kept and the box widens.
 */
export function CurveField({
  stops,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  presets = []
}: {
  stops: CurveStop[]
  onChange: (stops: CurveStop[]) => void
  min?: number
  max?: number
  step?: number
  presets?: readonly CurvePreset[]
}) {
  const box = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState(0)
  const at = Math.max(0, Math.min(selected, stops.length - 1))
  const current = stops[at]
  const { lo, hi } = curveSpan(stops, min, max)
  const valueAt = (y: number) => round(lo + (1 - y) * (hi - lo))

  const update = (i: number, patch: Partial<CurveStop>) => onChange(stops.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const drag = useStopDrag(box, setSelected, (i, p) => update(i, { t: round(p.x), value: valueAt(p.y) }))
  const add = (t: number, value: number) => {
    onChange([...stops, { t: round(t), value: round(value) }])
    setSelected(stops.length)
  }
  const remove = (i: number) => {
    onChange(stops.filter((_, j) => j !== i))
    setSelected(Math.max(0, i - 1))
  }
  const reverse = () => onChange(stops.map((s) => ({ ...s, t: round(1 - s.t) })))
  const key = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const s = stops[i]
    const nudge = e.shiftKey ? 10 : 1
    const moves: Record<string, () => void> = {
      ArrowLeft: () => update(i, { t: round(Math.max(0, s.t - 0.01 * nudge)) }),
      ArrowRight: () => update(i, { t: round(Math.min(1, s.t + 0.01 * nudge)) }),
      ArrowUp: () => update(i, { value: round(s.value + step * nudge) }),
      ArrowDown: () => update(i, { value: round(s.value - step * nudge) }),
      Delete: () => remove(i),
      Backspace: () => remove(i)
    }
    const run = moves[e.key]
    if (!run) return
    e.preventDefault()
    run()
  }

  const presetActions: MenuItem[] = presets.map((p) => ({ label: p.label, icon: <Spline />, onSelect: () => onChange(p.stops.map((s) => ({ ...s }))) }))
  const pointActions = (i: number): MenuItem[] => [
    { label: 'Reverse', icon: <ArrowLeftRight />, disabled: stops.length < 2, onSelect: reverse },
    { label: 'Remove', icon: <Trash2 />, danger: true, disabled: !stops.length, onSelect: () => remove(i) }
  ]
  const boxActions = (t: number, value: number): MenuItem[] => [
    { label: 'Add point here', icon: <Plus />, onSelect: () => add(t, value) },
    ...pointActions(at).slice(0, 1),
    ...(presetActions.length ? [{ label: '', separator: true }, ...presetActions] : [])
  ]
  const panelActions: MenuItem[] = [{ label: 'Add point', icon: <Plus />, onSelect: () => add(0.5, current?.value ?? (lo + hi) / 2) }, ...pointActions(at)]
  const pointerAt = (e: MouseEvent) => {
    const p = pointIn(e, box.current)
    return [p.x, valueAt(p.y)] as const
  }

  return (
    <div className="flex w-full min-w-0 select-none flex-col gap-2">
      <div
        ref={box}
        title="Click to add a point here"
        onClick={(e) => add(...pointerAt(e))}
        onContextMenu={(e) => openMenu(e, 'Curve', boxActions(...pointerAt(e)))}
        className="relative h-24 cursor-copy border border-line/60 tone-well-50"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <path d={curvePath(stops, lo, hi)} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="pointer-events-none absolute left-1 top-0.5 font-data text-[9px] text-faint">{round(hi, 2)}</span>
        <span className="pointer-events-none absolute bottom-0.5 left-1 font-data text-[9px] text-faint">{round(lo, 2)}</span>
        {stops.map((s, i) => (
          <button
            key={i}
            type="button"
            title={`Point ${i + 1}: ${round(s.value, 2)} at ${Math.round(s.t * 100)}%. Drag to move, arrows to nudge, Delete to remove.`}
            onPointerDown={drag.down(i)}
            onPointerMove={drag.move}
            onPointerUp={drag.up}
            onPointerCancel={drag.up}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={key(i)}
            onContextMenu={(e) => {
              setSelected(i)
              openMenu(e, `Point ${i + 1}`, pointActions(i))
            }}
            className={cn(
              'absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none border-2 focus-visible:outline-none',
              i === at ? 'z-10 border-accent bg-accent shadow-glow' : 'border-line-strong bg-panel'
            )}
            style={{ left: `${s.t * 100}%`, top: `${(1 - (s.value - lo) / (hi - lo)) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {current && (
          <>
            <ScrubNumber label="At" unit="%" value={Math.round(current.t * 100)} min={0} max={100} onChange={(p) => update(at, { t: p / 100 })} className="w-20" />
            <ScrubNumber label="Value" value={current.value} min={min} max={max} step={step} onChange={(v) => update(at, { value: v })} className="w-24" />
          </>
        )}
        <span className="ml-auto flex items-center gap-0.5">
          {panelActions.map((a) => (
            <Button key={a.label} size="sm" variant="ghost" icon={a.icon} title={a.label} disabled={a.disabled} onClick={() => a.onSelect?.()} />
          ))}
        </span>
      </div>
    </div>
  )
}
