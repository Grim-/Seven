import { useId, useMemo, useRef, type PointerEvent } from 'react'
import { Crosshair, RotateCcw, Trash2 } from 'lucide-react'
import { affordancesOf, createComponents, type ComponentDef } from '@shared/game/core'
import { InteractionPoint, interactionDefs } from '@shared/game/components/InteractionPoint'
import type { Point } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { useMapPointPick } from '../maps/mapPointPick'
import { Button, Input } from '../ui'
import { registerParamEditor } from './params/registry'

const tokenActions = ['approach', 'talk', 'trade', 'room', 'loot', 'seal']

const formatOffset = (x: number, y: number) => `${x >= 0 ? `+${x}` : x}, ${y >= 0 ? `+${y}` : y}`

/**
 * Interactive 2D visual pad used ONLY when editing a standalone template with no live map open.
 * Clicking or dragging sets the relative offset around the entity center — never manual number typing.
 */
function VisualOffsetPad({
  x,
  y,
  range = 96,
  onChange
}: {
  x: number
  y: number
  range?: number
  onChange: (next: { x: number; y: number }) => void
}) {
  const padRef = useRef<HTMLDivElement>(null)

  const pickFrom = (e: PointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1))
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1))
    onChange({ x: Math.round(nx * range), y: Math.round(ny * range) })
  }

  const leftPct = Math.max(0, Math.min(100, ((x / range + 1) / 2) * 100))
  const topPct = Math.max(0, Math.min(100, ((y / range + 1) / 2) * 100))

  return (
    <div
      ref={padRef}
      title="Click or drag to position relative to center"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pickFrom(e)
      }}
      onPointerMove={(e) => {
        if (e.buttons !== 1) return
        pickFrom(e)
      }}
      className="relative h-14 w-14 shrink-0 cursor-crosshair border border-line/60 tone-well-60 select-none"
    >
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line/40" />
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-line/40" />
      <div
        style={{ left: `${leftPct}%`, top: `${topPct}%` }}
        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 border border-accent bg-accent/80"
      />
    </div>
  )
}

/** The actions an interaction point can be for: the object's own verbs (from its pieces), then the usual ones. */
export function usePointActions(sources?: ComponentDef[], actions: string[] = tokenActions): string[] {
  const verbs = useMemo(() => affordancesOf(createComponents(sources)).flatMap(({ verb }) => (verb.key ? [verb.id, verb.key] : [verb.id])), [sources])
  return [...new Set([...verbs, ...actions])]
}

export function InteractionPoints({
  value,
  onChange,
  sources,
  actions = tokenActions,
  origin
}: {
  value?: ComponentDef[]
  onChange: (next: ComponentDef[]) => void
  sources?: ComponentDef[]
  actions?: string[]
  /** Entity center in map coordinates. When provided, points are placed by clicking directly on the map. */
  origin?: Point
}) {
  const list = useId()
  const armPick = useMapPointPick((s) => s.arm)
  const points = interactionDefs(value)
  const choices = usePointActions(sources, actions)

  const patch = (index: number, change: Record<string, unknown>) =>
    onChange(points.map((point, i) => (i === index ? { ...point, ...change } : point)))

  const nextAction = () => {
    const used = new Set(points.map((p) => String(p.action ?? '')))
    return ['', ...choices].find((key) => !used.has(key)) ?? ''
  }

  const addOnMap = () => {
    const action = nextAction()
    if (origin) {
      armPick({
        label: action ? `"${action}" interaction point` : 'interaction point',
        origin,
        onPick: (at) => {
          onChange([
            ...points,
            {
              type: InteractionPoint.type,
              action,
              x: Math.round(at.x - origin.x),
              y: Math.round(at.y - origin.y)
            }
          ])
        }
      })
      return
    }
    onChange([...points, { type: InteractionPoint.type, action, x: 0, y: 0 }])
  }

  const pickRowOnMap = (index: number, action: string) => {
    if (!origin) return
    armPick({
      label: action ? `"${action}" interaction point` : 'interaction point',
      origin,
      onPick: (at) => {
        patch(index, {
          x: Math.round(at.x - origin.x),
          y: Math.round(at.y - origin.y)
        })
      }
    })
  }

  return (
    <div className="flex flex-col gap-2 font-ui text-[12px] text-ink">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[10px] font-bold caps-10 text-dim">
          Interaction points {points.length > 0 ? `(${points.length})` : ''}
        </span>
        <Button
          size="sm"
          variant="secondary"
          icon={<Crosshair className="h-3 w-3 text-accent" />}
          onClick={addOnMap}
          title={origin ? 'Click on the map to place a new interaction point' : 'Add an interaction point'}
        >
          {origin ? 'Pick point on map' : 'Add point'}
        </Button>
      </div>

      <datalist id={list}>
        {choices.map((id) => (
          <option key={id} value={id} />
        ))}
      </datalist>

      {points.map((point, i) => {
        const px = Math.round(Number(point.x ?? 0))
        const py = Math.round(Number(point.y ?? 0))
        const action = String(point.action ?? '')
        return (
          <div
            key={i}
            className={cn(
              'flex items-center gap-1.5 border border-line/50 tone-panel-40 p-1.5',
              !origin && 'items-center'
            )}
          >
            {!origin && <VisualOffsetPad x={px} y={py} onChange={(next) => patch(i, next)} />}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Input
                list={list}
                className="h-7 text-[11.5px]"
                aria-label="Interaction"
                placeholder="Default interaction"
                value={action}
                onChange={(e) => patch(i, { action: e.target.value.trim() })}
              />
              <div className="flex items-center gap-1.5">
                <span className="font-data text-[10px] text-faint" title="Offset from entity center in map pixels">
                  {px === 0 && py === 0 ? 'Center' : formatOffset(px, py)}
                </span>
                <span className="flex-1" />
                {origin && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Crosshair className="h-3 w-3 text-accent" />}
                    onClick={() => pickRowOnMap(i, action)}
                    title="Click on the map to move this interaction point"
                  >
                    Move on map
                  </Button>
                )}
                {(px !== 0 || py !== 0) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => patch(i, { x: 0, y: 0 })}
                    title="Reset to center"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onChange(points.filter((_, j) => i !== j))}
                  title="Remove interaction point"
                >
                  <Trash2 className="h-3 w-3 text-alert" />
                </Button>
              </div>
            </div>
          </div>
        )
      })}

      {new Set(points.map((p) => p.action)).size < points.length && (
        <span className="text-[11px] text-warn">Duplicate interaction action. The last matching point takes precedence.</span>
      )}
    </div>
  )
}

registerParamEditor('interactionPoints', {
  wide: true,
  Editor: ({ value, values, onChange }) => (
    <InteractionPoints
      value={Array.isArray(value) ? value : []}
      sources={Array.isArray(values?.components) ? values.components : []}
      onChange={onChange}
    />
  )
})
