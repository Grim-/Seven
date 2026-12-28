import { useRef, useState, type ReactNode } from 'react'
import { assetUrl, useAsset } from '../../../store/data'
import { cn } from '../../../lib/cn'
import type { Sides } from './SidesField'

export function SliceView({
  asset,
  slice,
  onChange,
  disabled = false,
  showReadouts = true,
  className,
  children
}: {
  asset: string
  slice: Sides
  onChange: (next: Sides) => void
  disabled?: boolean
  showReadouts?: boolean
  className?: string
  children?: ReactNode
}) {
  const meta = useAsset(asset)
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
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
      const full = side % 2 ? size.w : size.h
      onChange(slice.map((v, i) => (i === side ? Math.round(Math.min(full, Math.max(0, at))) : v)) as Sides)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const lines = size
    ? [
        { x1: 0, y1: slice[0], x2: size.w, y2: slice[0], cursor: 'cursor-ns-resize' },
        { x1: size.w - slice[1], y1: 0, x2: size.w - slice[1], y2: size.h, cursor: 'cursor-ew-resize' },
        { x1: 0, y1: size.h - slice[2], x2: size.w, y2: size.h - slice[2], cursor: 'cursor-ns-resize' },
        { x1: slice[3], y1: 0, x2: slice[3], y2: size.h, cursor: 'cursor-ew-resize' }
      ]
    : []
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
      {showReadouts && size && (
        <>
          <span className="pointer-events-none absolute left-1/2 top-1 z-20 -translate-x-1/2 border border-line/60 tone-panel-90 px-1 font-data text-[10px] text-ink">
            {slice[0]}
          </span>
          <span className="pointer-events-none absolute bottom-1 left-1/2 z-20 -translate-x-1/2 border border-line/60 tone-panel-90 px-1 font-data text-[10px] text-ink">
            {slice[2]}
          </span>
          <span className="pointer-events-none absolute left-1 top-1/2 z-20 -translate-y-1/2 border border-line/60 tone-panel-90 px-1 font-data text-[10px] text-ink">
            {slice[3]}
          </span>
          <span className="pointer-events-none absolute right-1 top-1/2 z-20 -translate-y-1/2 border border-line/60 tone-panel-90 px-1 font-data text-[10px] text-ink">
            {slice[1]}
          </span>
        </>
      )}
      {children && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-10">
          <div className="pointer-events-auto">{children}</div>
        </div>
      )}
    </div>
  )
}
