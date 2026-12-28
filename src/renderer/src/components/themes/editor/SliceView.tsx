import { useRef, useState, type ReactNode } from 'react'
import { Check, Columns2, Link2, Unlink2 } from 'lucide-react'
import { assetUrl, useAsset } from '../../../store/data'
import { cn } from '../../../lib/cn'
import { Popover, type VectorLinkMode } from '../../ui'
import { inferVectorLinkMode } from '../../ui/VectorField'
import type { Sides } from './SidesField'

const EDGE_META = [
  { side: 0, short: 'T', label: 'Top slice (px)', pos: 'left-1/2 top-1 -translate-x-1/2' },
  { side: 1, short: 'R', label: 'Right slice (px)', pos: 'right-1 top-1/2 -translate-y-1/2' },
  { side: 2, short: 'B', label: 'Bottom slice (px)', pos: 'bottom-1 left-1/2 -translate-x-1/2' },
  { side: 3, short: 'L', label: 'Left slice (px)', pos: 'left-1 top-1/2 -translate-y-1/2' }
] as const

const MODE_OPTIONS: { id: VectorLinkMode; label: string; detail: string; Icon: typeof Link2 }[] = [
  { id: 'all', label: 'Sync all 4', detail: 'Drag or edit moves all sides together', Icon: Link2 },
  { id: 'pairs', label: 'Axis pairs', detail: 'Top/Bottom & Left/Right together', Icon: Columns2 },
  { id: 'free', label: 'Individual', detail: 'Move each guide independently', Icon: Unlink2 }
]

const MODE_ICON: Record<VectorLinkMode, typeof Link2> = {
  all: Link2,
  pairs: Columns2,
  free: Unlink2
}

export function applySliceChange(current: Sides, side: number, value: number, mode: VectorLinkMode): Sides {
  if (mode === 'all') return [value, value, value, value]
  if (mode === 'pairs') {
    const next: Sides = [...current]
    if (side === 0 || side === 2) {
      next[0] = value
      next[2] = value
    } else {
      next[1] = value
      next[3] = value
    }
    return next
  }
  return current.map((v, i) => (i === side ? value : v)) as Sides
}

export function SliceView({
  asset,
  slice,
  onChange,
  disabled = false,
  showReadouts = true,
  linkMode: controlledMode,
  onLinkModeChange,
  className,
  children
}: {
  asset: string
  slice: Sides
  onChange: (next: Sides) => void
  disabled?: boolean
  showReadouts?: boolean
  linkMode?: VectorLinkMode
  onLinkModeChange?: (next: VectorLinkMode) => void
  className?: string
  children?: ReactNode
}) {
  const meta = useAsset(asset)
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [innerMode, setInnerMode] = useState<VectorLinkMode>(() => inferVectorLinkMode(slice, true, true))
  const [editingSide, setEditingSide] = useState<number | null>(null)
  const [editDraft, setEditDraft] = useState('')

  const mode = controlledMode ?? innerMode
  const setMode = (next: VectorLinkMode) => {
    setInnerMode(next)
    onLinkModeChange?.(next)
    if (next === 'all') onChange([slice[0], slice[0], slice[0], slice[0]])
    else if (next === 'pairs') onChange([slice[0], slice[1], slice[0], slice[1]])
  }

  const clampSide = (side: number, raw: number): number => {
    const full = size ? (side % 2 ? size.w : size.h) : 512
    return Math.round(Math.min(full, Math.max(0, raw)))
  }

  const drag = (side: number) => (e: React.PointerEvent) => {
    if (disabled) return
    const el = svg.current
    if (!el || !size) return
    e.preventDefault()
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect()
      const x = ((ev.clientX - r.left) / r.width) * size.w
      const y = ((ev.clientY - r.top) / r.height) * size.h
      const at = [y, size.w - x, size.h - y, x][side]
      const activeMode: VectorLinkMode = ev.shiftKey ? 'all' : mode
      const clamped = clampSide(side, at)
      onChange(applySliceChange(slice, side, clamped, activeMode))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const beginEdit = (side: number) => {
    if (disabled) return
    setEditingSide(side)
    setEditDraft(String(slice[side]))
  }

  const commitEdit = (side: number, save: boolean) => {
    if (save) {
      const parsed = Number(editDraft.trim())
      if (Number.isFinite(parsed)) {
        onChange(applySliceChange(slice, side, clampSide(side, parsed), mode))
      }
    }
    setEditingSide(null)
  }

  const lines = size
    ? [
        { x1: 0, y1: slice[0], x2: size.w, y2: slice[0], cursor: 'cursor-ns-resize' },
        { x1: size.w - slice[1], y1: 0, x2: size.w - slice[1], y2: size.h, cursor: 'cursor-ew-resize' },
        { x1: 0, y1: size.h - slice[2], x2: size.w, y2: size.h - slice[2], cursor: 'cursor-ns-resize' },
        { x1: slice[3], y1: 0, x2: slice[3], y2: size.h, cursor: 'cursor-ew-resize' }
      ]
    : []

  const ModeIcon = MODE_ICON[mode]

  return (
    <div className={cn('relative w-full max-w-[300px] select-none border border-line/50', className)}>
      {meta && (
        <img
          src={assetUrl(meta)}
          alt=""
          draggable={false}
          className="block w-full"
          onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        />
      )}
      {size && (
        <svg ref={svg} viewBox={`0 0 ${size.w} ${size.h}`} preserveAspectRatio="none" className="absolute inset-0 z-10 h-full w-full overflow-visible">
          {lines.map(({ cursor, ...l }, side) => (
            <g key={side} className={disabled ? 'cursor-default' : cursor} onPointerDown={drag(side)}>
              <line {...l} className="stroke-transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" />
              <line {...l} className="stroke-accent" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>
      )}
      {size && !disabled && (
        <div className="absolute left-1 top-1 z-30">
          <Popover
            title="Guide sync mode"
            align="start"
            trigger={
              <button
                type="button"
                title={
                  mode === 'all'
                    ? 'Guides synced (all 4 move together) — click to change'
                    : mode === 'pairs'
                      ? 'Guides paired (V / H) — click to change'
                      : 'Guides independent — click to change'
                }
                className={cn(
                  'flex h-5 w-5 items-center justify-center border transition-colors cursor-pointer',
                  mode === 'free'
                    ? 'border-line/60 tone-panel-90 text-dim hover:border-line hover:text-ink'
                    : 'border-accent/80 tone-panel-90 text-accent hover:border-accent'
                )}
              >
                <ModeIcon className="h-3 w-3" />
              </button>
            }
          >
            {(close) => (
              <div className="flex w-52 flex-col gap-0.5 p-1">
                {MODE_OPTIONS.map(({ id, label, detail, Icon }) => {
                  const active = mode === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setMode(id)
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
        </div>
      )}
      {showReadouts &&
        size &&
        EDGE_META.map(({ side, label, pos }) =>
          editingSide === side ? (
            <input
              key={side}
              autoFocus
              value={editDraft}
              title={label}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setEditDraft(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={() => commitEdit(side, true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitEdit(side, true)
                if (e.key === 'Escape') commitEdit(side, false)
              }}
              className={cn(
                'absolute z-30 w-10 border border-accent tone-well-90 px-1 py-0 text-center font-data text-[10px] text-ink outline-none',
                pos
              )}
            />
          ) : (
            <button
              key={side}
              type="button"
              disabled={disabled}
              title={disabled ? label : `${label} — click to type exact value`}
              onClick={() => beginEdit(side)}
              className={cn(
                'absolute z-20 border border-line/60 tone-panel-90 px-1 font-data text-[10px] text-ink transition-colors',
                !disabled && 'cursor-text hover:border-accent hover:text-accent',
                pos
              )}
            >
              {slice[side]}
            </button>
          )
        )}
      {children && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-10">
          <div className="pointer-events-auto">{children}</div>
        </div>
      )}
    </div>
  )
}
