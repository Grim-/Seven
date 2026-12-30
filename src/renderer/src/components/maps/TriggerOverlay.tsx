import { useState, type MouseEvent } from 'react'
import { LogOut, MousePointerClick, Zap } from 'lucide-react'
import { shapeBounds, type Bounds, type Point, type Size } from '@shared/shapes'
import { describeTriggerSummary, type TriggerDef } from '@shared/game/triggers'
import { OutlinePath } from '../shapes/OutlinePath'
import { boxPlace, boxSvg } from '../space/boxFrame'
import { EditableBox } from '../space/EditableBox'
import { cn } from '../../lib/cn'

interface Props {
  /** The map's box (`mapBounds`), which it covers. */
  area: Bounds
  triggers: TriggerDef[]
  objectCenters?: Map<string, Point>
  selected?: string | null
  snapTile?: Size
  onPick?: (trigger: TriggerDef) => void
  onMove?: (id: string, delta: Point) => void
  /** A box trigger moved or reshaped by its handles. */
  onReshape?: (id: string, bounds: Bounds) => void
  onMenu?: (e: MouseEvent, trigger: TriggerDef) => void
  routed?: boolean
  className?: string
}

function TriggerZone({
  trigger: t,
  index,
  area,
  selected,
  routed,
  snapTile,
  onHover,
  onPick,
  onMove,
  onReshape,
  onMenu
}: {
  trigger: TriggerDef
  index: number
  area: Bounds
  selected: boolean
  routed: boolean
  snapTile?: Size
  onHover: (id: string | null) => void
  onPick?: (trigger: TriggerDef) => void
  onMove?: (id: string, delta: Point) => void
  onReshape?: (id: string, bounds: Bounds) => void
  onMenu?: (e: MouseEvent, trigger: TriggerDef) => void
}) {
  const canDrag = Boolean(onMove)
  const canResize = Boolean(onReshape && t.shape.kind === 'box')
  const baseBounds = shapeBounds(t.shape)
  const isEnter = t.fires === 'enter'
  const isExit = t.fires === 'exit'
  const interactive = canDrag || !routed

  const hasObjectTarget = t.targets.some((x) => x.kind === 'object')
  const hasLogicTarget = t.targets.some((x) => x.kind === 'board' && x.boardKind === 'logic')
  const hasStoryTarget = t.targets.some((x) => x.kind === 'board' && x.boardKind !== 'logic')

  return (
    <EditableBox
      box={baseBounds}
      extent={area}
      origin={area}
      selected={selected && canResize}
      movable={canDrag}
      handles={canResize ? undefined : []}
      options={{ min: 16 }}
      gridStep={snapTile}
      onSelect={() => onPick?.(t)}
      onCommit={(b, grip) => {
        onPick?.(t)
        if (grip === 'move') {
          const delta = { x: Math.round(b.x - baseBounds.x), y: Math.round(b.y - baseBounds.y) }
          if (delta.x || delta.y) onMove?.(t.id, delta)
        } else onReshape?.(t.id, { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })
      }}
      onMenu={onMenu ? (e) => onMenu(e, t) : undefined}
      onMouseEnter={() => onHover(t.id)}
      onMouseLeave={() => onHover(null)}
      role="button"
      tabIndex={-1}
      title={`${t.name} · ${describeTriggerSummary(t)}${canDrag ? ' · Drag to move' : ''}`}
      style={{ animationDelay: `${0.1 + index * 0.05}s` }}
      className={cn(
        'border-2 border-dashed font-ui transition-colors select-none',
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
    </EditableBox>
  )
}

export function TriggerOverlay({
  area,
  triggers,
  objectCenters,
  selected,
  snapTile,
  onPick,
  onMove,
  onReshape,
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
    <div style={boxPlace(area)} className={cn('pointer-events-none absolute z-10', className)}>
      {wires.length > 0 && (
        <svg viewBox={boxSvg(area).viewBox} className="pointer-events-none absolute inset-0 z-[17] h-full w-full overflow-visible">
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
          snapTile={snapTile}
          onHover={setHoveredId}
          onPick={onPick}
          area={area}
          onMove={onMove}
          onReshape={onReshape}
          onMenu={onMenu}
        />
      ))}
    </div>
  )
}
