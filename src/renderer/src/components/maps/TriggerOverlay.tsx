import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { LogOut, MousePointerClick, Zap } from 'lucide-react'
import { shapeBounds, type Point, type Size } from '@shared/shapes'
import { describeTriggerSummary, type TriggerDef } from '@shared/game/triggers'
import { OutlinePath } from '../shapes/OutlinePath'
import { useViewZoom } from '../space/viewZoom'
import { useSpaceDrag } from '../space/useSpaceDrag'
import { cn } from '../../lib/cn'

interface Props {
  size: Size
  triggers: TriggerDef[]
  objectCenters?: Map<string, Point>
  selected?: string | null
  onPick?: (trigger: TriggerDef) => void
  onMove?: (id: string, delta: Point) => void
  onResize?: (id: string, w: number, h: number) => void
  onMenu?: (e: MouseEvent, trigger: TriggerDef) => void
  routed?: boolean
  className?: string
}

type DragMode = 'move' | 'resize'

function TriggerZone({
  trigger: t,
  index,
  selected,
  routed,
  onHover,
  onPick,
  onMove,
  onResize,
  onMenu
}: {
  trigger: TriggerDef
  index: number
  selected: boolean
  routed: boolean
  onHover: (id: string | null) => void
  onPick?: (trigger: TriggerDef) => void
  onMove?: (id: string, delta: Point) => void
  onResize?: (id: string, w: number, h: number) => void
  onMenu?: (e: MouseEvent, trigger: TriggerDef) => void
}) {
  const zoom = useViewZoom()
  const boxRef = useRef<HTMLDivElement>(null)
  const canDrag = Boolean(onMove)
  const canResize = Boolean(onResize && t.shape.kind === 'box')

  const drag = useSpaceDrag<DragMode>(
    canDrag,
    (d) => {
      onPick?.(t)
      const dx = Math.round(d.delta.x / zoom)
      const dy = Math.round(d.delta.y / zoom)
      if (d.mode === 'resize' && canResize) {
        const b = shapeBounds(t.shape)
        onResize?.(t.id, Math.max(16, Math.round(b.w + dx)), Math.max(16, Math.round(b.h + dy)))
        return
      }
      if (dx || dy) onMove?.(t.id, { x: dx, y: dy })
    },
    () => onPick?.(t)
  )

  const baseBounds = shapeBounds(t.shape)
  const dxLive = drag.live ? drag.live.delta.x / zoom : 0
  const dyLive = drag.live ? drag.live.delta.y / zoom : 0
  const isResizing = drag.live?.mode === 'resize'
  const left = isResizing ? baseBounds.x : baseBounds.x + dxLive
  const top = isResizing ? baseBounds.y : baseBounds.y + dyLive
  const width = isResizing ? Math.max(16, baseBounds.w + dxLive) : baseBounds.w
  const height = isResizing ? Math.max(16, baseBounds.h + dyLive) : baseBounds.h
  const isEnter = t.fires === 'enter'
  const isExit = t.fires === 'exit'
  const interactive = canDrag || !routed

  const hasObjectTarget = t.targets.some((x) => x.kind === 'object')
  const hasLogicTarget = t.targets.some((x) => x.kind === 'board' && x.boardKind === 'logic')
  const hasStoryTarget = t.targets.some((x) => x.kind === 'board' && x.boardKind !== 'logic')

  return (
    <div
      ref={boxRef}
      role="button"
      tabIndex={-1}
      draggable={false}
      data-hit={interactive || undefined}
      data-keep={canDrag || undefined}
      title={`${t.name} · ${describeTriggerSummary(t)}${canDrag ? ' · Drag to move' : ''}`}
      onMouseEnter={() => onHover(t.id)}
      onMouseLeave={() => onHover(null)}
      onPointerDown={
        canDrag
          ? (e: PointerEvent<HTMLDivElement>) => {
              if (e.button !== 0) return
              e.preventDefault()
              e.stopPropagation()
              drag.begin('move', boxRef)(e)
            }
          : undefined
      }
      onPointerMove={canDrag ? drag.move : undefined}
      onPointerUp={canDrag ? drag.end : undefined}
      onPointerCancel={canDrag ? drag.end : undefined}
      onClick={
        !canDrag && !routed
          ? (e) => {
              e.stopPropagation()
              onPick?.(t)
            }
          : undefined
      }
      onContextMenu={
        onMenu
          ? (e) => {
              e.preventDefault()
              e.stopPropagation()
              onMenu(e, t)
            }
          : undefined
      }
      style={{
        left,
        top,
        width,
        height,
        animationDelay: `${0.1 + index * 0.05}s`
      }}
      className={cn(
        'absolute border-2 border-dashed transition-colors font-ui touch-none select-none',
        interactive ? 'pointer-events-auto' : 'pointer-events-none',
        canDrag ? 'cursor-grab active:cursor-grabbing' : interactive ? 'cursor-pointer' : '',
        selected
          ? 'z-[16] border-accent bg-accent/20 shadow-[0_0_12px_color-mix(in_srgb,var(--color-accent)_calc(40%*var(--glow)),transparent)]'
          : 'z-[15] border-accent/70 bg-accent/10 hover:border-accent hover:bg-accent/20'
      )}
    >
      {t.shape.kind === 'outline' && <OutlinePath points={t.shape.points} bounds={baseBounds} />}
      <span
        className={cn(
          'absolute -top-3.5 left-1 flex items-center gap-1 border px-1.5 py-px text-[9px] font-bold caps shadow-sm select-none',
          canDrag ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none',
          isEnter
            ? 'border-accent tone-panel-90 text-accent'
            : isExit
              ? 'border-tint-cyan tone-panel-90 text-tint-cyan'
              : 'border-secondary-ink tone-panel-90 text-secondary-ink'
        )}
      >
        {isEnter ? (
          <Zap className="h-2.5 w-2.5 text-accent shrink-0" />
        ) : isExit ? (
          <LogOut className="h-2.5 w-2.5 text-tint-cyan shrink-0" />
        ) : (
          <MousePointerClick className="h-2.5 w-2.5 text-secondary-ink shrink-0" />
        )}
        <span className="truncate max-w-[140px]">{t.name}</span>
        {(hasObjectTarget || hasLogicTarget || hasStoryTarget) && (
          <span className="ml-0.5 flex items-center gap-0.5">
            {hasObjectTarget && <span className="h-1.5 w-1.5 bg-tint-cyan" title="Links to Map Object" />}
            {hasLogicTarget && <span className="h-1.5 w-1.5 bg-tint-blue" title="Runs Logic Board" />}
            {hasStoryTarget && <span className="h-1.5 w-1.5 bg-accent" title="Runs Storyboard" />}
          </span>
        )}
      </span>
      {selected && canResize && (
        <span
          data-hit
          data-keep
          title="Drag to resize trigger"
          onPointerDown={(e: PointerEvent<HTMLSpanElement>) => {
            if (e.button !== 0) return
            e.preventDefault()
            e.stopPropagation()
            drag.begin('resize', boxRef)(e)
          }}
          onPointerMove={drag.move}
          onPointerUp={drag.end}
          onPointerCancel={drag.end}
          className="shape-handle pointer-events-auto -bottom-1.5 -right-1.5 cursor-nwse-resize"
        />
      )}
    </div>
  )
}

export function TriggerOverlay({
  size,
  triggers,
  objectCenters,
  selected,
  onPick,
  onMove,
  onResize,
  onMenu,
  routed = false,
  className
}: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const focusId = hoveredId ?? selected ?? null

  // Directional SVG wires from the hovered/selected TriggerZone to its linked map objects
  const wires: { key: string; from: Point; to: Point }[] = []
  if (focusId && objectCenters && objectCenters.size > 0) {
    const active = triggers.find((t) => t.id === focusId)
    if (active) {
      const b = shapeBounds(active.shape)
      const from: Point = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
      for (const tgt of active.targets) {
        if (tgt.kind !== 'object') continue
        const to = objectCenters.get(tgt.targetKey)
        if (to) wires.push({ key: tgt.id, from, to })
      }
    }
  }

  return (
    <div style={{ width: size.w, height: size.h }} className={cn('pointer-events-none absolute inset-0 z-10', className)}>
      {wires.length > 0 && (
        <svg width={size.w} height={size.h} className="pointer-events-none absolute inset-0 z-[17] overflow-visible">
          <defs>
            <marker id="tz-wire-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-tint-cyan" />
            </marker>
          </defs>
          {wires.map(({ key, from, to }) => {
            const mx = (from.x + to.x) / 2
            const my = Math.min(from.y, to.y) - Math.min(80, Math.hypot(to.x - from.x, to.y - from.y) * 0.22)
            return (
              <path
                key={key}
                d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
                fill="none"
                strokeWidth={2}
                strokeDasharray="6 4"
                markerEnd="url(#tz-wire-arrow)"
                className="stroke-tint-cyan/90"
              />
            )
          })}
        </svg>
      )}
      {triggers.map((t, index) => (
        <TriggerZone
          key={t.id}
          trigger={t}
          index={index}
          selected={selected === t.id}
          routed={routed}
          onHover={setHoveredId}
          onPick={onPick}
          onMove={onMove}
          onResize={onResize}
          onMenu={onMenu}
        />
      ))}
    </div>
  )
}
