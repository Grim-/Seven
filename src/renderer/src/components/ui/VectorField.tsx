import { useState } from 'react'
import { Check, Columns2, Link2, Unlink2 } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Popover } from './Popover'
import { ScrubNumber } from './ScrubNumber'

export type Vec2 = [number, number]
export type Vec3 = [number, number, number]
export type Vec4 = [number, number, number, number]

export type VectorLinkMode = 'all' | 'pairs' | 'free'

export interface VectorFieldProps<T extends number[]> {
  value: T
  onChange: (next: T) => void
  /** Axis labels per channel (defaults by length: X/Y, X/Y/Z, or T/R/B/L when pairs=true else X/Y/Z/W). */
  labels?: readonly string[]
  /** Human-readable name of what this field controls, used in per-channel tooltips. */
  description?: string
  min?: number
  max?: number
  step?: number
  unit?: string
  defaultValue?: T
  /** Enable uniform link toggle (default true). */
  linkable?: boolean
  /** Enable V/H pair linking for 4-channel box vectors like [Top, Right, Bottom, Left]. */
  pairs?: boolean
  /** When linked, scale other channels proportionally instead of setting identical values (great for W×H). */
  proportional?: boolean
  /** Optional controlled link mode. */
  mode?: VectorLinkMode
  /** Called when the user picks a new link mode. */
  onModeChange?: (next: VectorLinkMode) => void
  /** Optional initial link mode; otherwise inferred from current values. */
  initialLink?: VectorLinkMode
  /** Small enough for a node's port row. */
  dense?: boolean
  /** Only fire `onChange` on drag release instead of mid-drag. */
  commitOnRelease?: boolean
  className?: string
}

const DEFAULT_LABELS: Record<number, readonly string[]> = {
  2: ['X', 'Y'],
  3: ['X', 'Y', 'Z'],
  4: ['X', 'Y', 'Z', 'W']
}
const BOX_LABELS: readonly string[] = ['T', 'R', 'B', 'L']
const BOX_LONG_LABELS: readonly string[] = ['Top', 'Right', 'Bottom', 'Left']

export function inferVectorLinkMode(value: readonly number[], linkable: boolean, pairs: boolean): VectorLinkMode {
  if (!linkable) return 'free'
  if (value.every((v) => v === value[0])) return 'all'
  if (pairs && value.length === 4 && value[0] === value[2] && value[1] === value[3]) return 'pairs'
  return 'free'
}

const MODE_ICON: Record<VectorLinkMode, typeof Link2> = {
  all: Link2,
  pairs: Columns2,
  free: Unlink2
}

export function VectorField<T extends number[]>({
  value,
  onChange,
  labels,
  description,
  min = -512,
  max = 512,
  step = 1,
  unit,
  defaultValue,
  linkable = true,
  pairs = false,
  proportional = false,
  mode: controlledMode,
  onModeChange,
  initialLink,
  dense = false,
  commitOnRelease = false,
  className
}: VectorFieldProps<T>) {
  const scrubClass = dense ? 'h-6' : undefined
  const [innerMode, setInnerMode] = useState<VectorLinkMode>(() => initialLink ?? inferVectorLinkMode(value, linkable, pairs))
  const mode = controlledMode ?? innerMode
  const effectiveMode: VectorLinkMode = linkable ? mode : 'free'

  const selectMode = (next: VectorLinkMode) => {
    setInnerMode(next)
    onModeChange?.(next)
    if (next === 'all' && !proportional) {
      onChange(value.map(() => value[0]) as T)
    } else if (next === 'pairs' && value.length === 4) {
      onChange([value[0], value[1], value[0], value[1]] as T)
    }
  }

  const updateChannel = (index: number, nextVal: number) => {
    if (effectiveMode === 'all') {
      if (proportional && value[index] !== 0) {
        const ratio = nextVal / value[index]
        const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0
        onChange(
          value.map((v, i) => {
            if (i === index) return nextVal
            return Number((Math.round((v * ratio - min) / step) * step + min).toFixed(decimals))
          }) as T
        )
        return
      }
      onChange(value.map(() => nextVal) as T)
      return
    }
    if (effectiveMode === 'pairs' && value.length === 4) {
      const next = [...value] as T
      if (index === 0 || index === 2) {
        next[0] = nextVal
        next[2] = nextVal
      } else {
        next[1] = nextVal
        next[3] = nextVal
      }
      onChange(next)
      return
    }
    onChange(value.map((old, i) => (i === index ? nextVal : old)) as T)
  }

  const ModeIcon = MODE_ICON[effectiveMode]
  const compactBox = pairs && value.length === 4
  const resolvedLabels = labels ?? (compactBox ? BOX_LABELS : (DEFAULT_LABELS[value.length] ?? []))

  const modeOptions: { id: VectorLinkMode; label: string; detail: string; Icon: typeof Link2 }[] = [
    {
      id: 'all',
      label: proportional ? 'Proportional' : compactBox ? 'All sides' : 'Linked',
      detail: proportional ? 'Scale channels together' : compactBox ? 'All 4 sides equal' : 'All channels equal',
      Icon: Link2
    },
    ...(compactBox
      ? [{ id: 'pairs' as const, label: 'Axis pairs', detail: 'Top/Bottom & Left/Right', Icon: Columns2 }]
      : []),
    {
      id: 'free',
      label: 'Individual',
      detail: compactBox ? 'Edit T, R, B, L separately' : 'Edit each channel separately',
      Icon: Unlink2
    }
  ]

  const modeTitle =
    effectiveMode === 'all'
      ? proportional
        ? 'Proportional lock — click to change link mode'
        : 'All linked — click to change link mode'
      : effectiveMode === 'pairs'
        ? 'Paired (V / H) — click to change link mode'
        : 'Individual — click to change link mode'

  const tip = (part: string) => (description ? `${description} — ${part}` : part)

  return (
    <div className={cn('flex min-w-0 items-center', dense ? 'gap-1.5' : 'gap-1', className)}>
      {linkable && (
        <Popover
          title="Link mode"
          align="start"
          trigger={
            <button
              type="button"
              title={modeTitle}
              className={cn(
                'flex shrink-0 items-center justify-center border transition-colors cursor-pointer',
                dense ? 'h-6 w-6' : 'h-7 w-7',
                effectiveMode === 'free'
                  ? 'border-line/45 tone-well-50 text-dim hover:border-line hover:text-ink'
                  : 'border-accent/60 bg-accent/12 text-accent hover:border-accent'
              )}
            >
              <ModeIcon className="h-3.5 w-3.5" />
            </button>
          }
        >
          {(close) => (
            <div className="flex w-52 flex-col gap-0.5 p-1">
              {modeOptions.map(({ id, label, detail, Icon }) => {
                const active = effectiveMode === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      selectMode(id)
                      close()
                    }}
                    className={cn(
                      'flex items-center gap-2 px-2 py-1.5 text-left transition-colors cursor-pointer',
                      active ? 'bg-accent/15 text-accent' : 'text-ink hover:tone-well-60'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-ui text-[11px] leading-tight">{label}</span>
                      <span className="font-ui text-[9.5px] leading-tight text-faint">{detail}</span>
                    </span>
                    {active && <Check className="h-3 w-3 shrink-0 text-accent" />}
                  </button>
                )
              })}
            </div>
          )}
        </Popover>
      )}

      {compactBox && effectiveMode === 'all' ? (
        <ScrubNumber
          label="ALL"
          title={tip('All 4 sides')}
          value={value[0]}
          min={min}
          max={max}
          step={step}
          unit={unit}
          defaultValue={defaultValue?.[0]}
          commitOnRelease={commitOnRelease}
          onChange={(n) => updateChannel(0, n)}
          className="w-28"
        />
      ) : compactBox && effectiveMode === 'pairs' ? (
        <div className="grid min-w-0 flex-1 max-w-60 grid-cols-2 gap-1">
          <ScrubNumber
            label="V"
            title={tip('Top & Bottom')}
            value={value[0]}
            min={min}
            max={max}
            step={step}
            unit={unit}
            defaultValue={defaultValue?.[0]}
            commitOnRelease={commitOnRelease}
            onChange={(n) => updateChannel(0, n)}
          />
          <ScrubNumber
            label="H"
            title={tip('Left & Right')}
            value={value[1]}
            min={min}
            max={max}
            step={step}
            unit={unit}
            defaultValue={defaultValue?.[1]}
            commitOnRelease={commitOnRelease}
            onChange={(n) => updateChannel(1, n)}
          />
        </div>
      ) : (
        <div
          className="grid min-w-0 flex-1 gap-1"
          style={{ gridTemplateColumns: `repeat(${value.length}, minmax(${dense ? '4.75rem' : '4.25rem'}, 1fr))` }}
        >
          {value.map((v, i) => (
            <ScrubNumber
              key={resolvedLabels[i] ?? i}
              className={scrubClass}
              label={resolvedLabels[i] ?? String(i)}
              title={tip(compactBox ? (BOX_LONG_LABELS[i] ?? String(i)) : (resolvedLabels[i] ?? String(i)))}
              value={v}
              min={min}
              max={max}
              step={step}
              unit={unit}
              defaultValue={defaultValue?.[i]}
              commitOnRelease={commitOnRelease}
              onChange={(n) => updateChannel(i, n)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
