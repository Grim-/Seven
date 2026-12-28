import { useMemo, useRef, type MouseEvent, type PointerEvent } from 'react'
import { Compass, Crosshair, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { affordancesOf, createComponents, type ComponentDef } from '@shared/game/core'
import { InteractionPoint, interactionDefs } from '@shared/game/components/InteractionPoint'
import type { Point } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { useMapPointPick } from '../maps/mapPointPick'
import { BrowsePick, Button, Popover, VectorField, askText, openMenu, type BrowseOption, type MenuItem } from '../ui'
import { registerParamEditor } from './params/registry'

const tokenActions = ['approach', 'talk', 'trade', 'room', 'loot', 'seal']
const CUSTOM_ACTION = '__custom__'

/**
 * Compact 2D visual offset pad shown in a popover when editing a standalone template without a map or stage.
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
      className="relative h-28 w-28 cursor-crosshair select-none border border-line/60 tone-well-60"
    >
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line/40" />
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-line/40" />
      <div
        style={{ left: `${leftPct}%`, top: `${topPct}%` }}
        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-accent bg-accent/80"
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
  origin,
  onPickStage,
  selectedIndex = null,
  onSelectIndex
}: {
  value?: ComponentDef[]
  onChange: (next: ComponentDef[]) => void
  sources?: ComponentDef[]
  actions?: string[]
  /** Entity center in map coordinates. When provided, points can be placed by clicking directly on the map. */
  origin?: Point
  /** Arms interactive point-drop mode on a Studio stage (e.g. Map Object Studio). */
  onPickStage?: () => void
  selectedIndex?: number | null
  onSelectIndex?: (index: number | null) => void
}) {
  const armPick = useMapPointPick((s) => s.arm)
  const points = interactionDefs(value)
  const pieceVerbs = useMemo(
    () => new Set(affordancesOf(createComponents(sources)).flatMap(({ verb }) => (verb.key ? [verb.id, verb.key] : [verb.id]))),
    [sources]
  )
  const choices = usePointActions(sources, actions)

  const patch = (index: number, change: Record<string, unknown>) =>
    onChange(points.map((point, i) => (i === index ? { ...point, ...change } : point)))

  const removeAt = (index: number) => {
    if (selectedIndex === index) onSelectIndex?.(null)
    onChange(points.filter((_, j) => index !== j))
  }

  const nextAction = () => {
    const used = new Set(points.map((p) => String(p.action ?? '')))
    return ['', ...choices].find((key) => !used.has(key)) ?? ''
  }

  const addHere = (offset: Point = { x: 0, y: 0 }) => {
    const action = nextAction()
    const next = [...points, { type: InteractionPoint.type, action, x: offset.x, y: offset.y }]
    onChange(next)
    onSelectIndex?.(next.length - 1)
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
    if (onPickStage) {
      onPickStage()
      return
    }
    addHere()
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

  const optionsFor = (currentAction: string): BrowseOption[] => {
    const base: BrowseOption[] = [
      { value: '', label: 'Any action (default)', group: 'Target' },
      ...choices.map((id) => ({
        value: id,
        label: id,
        group: pieceVerbs.has(id) ? 'Piece Actions' : 'Standard Actions'
      }))
    ]
    if (currentAction && !choices.includes(currentAction)) {
      base.push({ value: currentAction, label: currentAction, group: 'Custom' })
    }
    base.push({ value: CUSTOM_ACTION, label: '+ Custom action key…', group: 'Custom' })
    return base
  }

  const rowMenu = (e: MouseEvent, index: number, action: string, px: number, py: number) => {
    e.preventDefault()
    const items: MenuItem[] = [
      ...(origin
        ? [{ label: 'Pick spot on map', icon: <Crosshair className="h-3.5 w-3.5" />, onSelect: () => pickRowOnMap(index, action) }]
        : []),
      {
        label: 'Custom action key…',
        onSelect: () =>
          askText('Interaction action', 'Action key (leave empty for default)', action, async (next) => {
            patch(index, { action: next.trim() })
          })
      },
      {
        label: 'Reset to center (0, 0)',
        icon: <RotateCcw className="h-3.5 w-3.5" />,
        disabled: px === 0 && py === 0,
        onSelect: () => patch(index, { x: 0, y: 0 })
      },
      {
        label: 'Remove point',
        icon: <Trash2 className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => removeAt(index)
      }
    ]
    openMenu(e, action || 'Interaction point', items)
  }

  return (
    <div className="flex flex-col gap-1.5 font-ui text-[12px] text-ink">
      <div className="flex items-center justify-between gap-1.5">
        <span className="font-label text-[10px] font-bold caps-10 text-dim">
          Interaction points {points.length > 0 ? `(${points.length})` : ''}
        </span>
        <div className="flex items-center gap-1">
          {(origin || onPickStage) && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Crosshair className="h-3 w-3 text-accent" />}
              onClick={addOnMap}
              title={origin ? 'Click directly on the map to drop an interaction point' : 'Click on the stage to drop an interaction point [I]'}
            >
              {origin ? 'Pick on map' : 'Drop on stage'}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus className="h-3 w-3" />}
            onClick={() => addHere()}
            title="Add interaction point at center (0, 0)"
          >
            {origin || onPickStage ? undefined : 'Add point'}
          </Button>
        </div>
      </div>

      {points.map((point, i) => {
        const px = Math.round(Number(point.x ?? 0))
        const py = Math.round(Number(point.y ?? 0))
        const action = String(point.action ?? '')
        const selected = selectedIndex === i
        return (
          <div
            key={i}
            onClick={() => onSelectIndex?.(i)}
            onContextMenu={(e) => rowMenu(e, i, action, px, py)}
            className={cn(
              'flex flex-col gap-1 border p-1.5 transition-colors',
              selected ? 'border-accent/70 bg-accent/8' : 'border-line/50 tone-well-50 hover:border-line'
            )}
          >
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <BrowsePick
                  value={action}
                  options={optionsFor(action)}
                  placeholder="Any action (default)"
                  clearable={false}
                  searchable={choices.length > 6}
                  onChange={(picked) => {
                    if (picked === CUSTOM_ACTION) {
                      askText('Interaction action', 'Action key', action, async (next) => {
                        patch(i, { action: next.trim() })
                      })
                      return
                    }
                    patch(i, { action: picked ?? '' })
                  }}
                />
              </div>
              {origin && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    pickRowOnMap(i, action)
                  }}
                  title="Click on the map to move this point"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border border-line/50 tone-panel-70 text-accent transition-colors hover:border-accent"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                </button>
              )}
              {!origin && !onPickStage && (
                <Popover
                  side="top"
                  align="end"
                  className="p-2"
                  trigger={
                    <span
                      title="Drag on 2D offset pad"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border border-line/50 tone-panel-70 text-dim transition-colors hover:border-accent hover:text-accent"
                    >
                      <Compass className="h-3.5 w-3.5" />
                    </span>
                  }
                >
                  <VisualOffsetPad x={px} y={py} onChange={(next) => patch(i, next)} />
                </Popover>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  removeAt(i)
                }}
                title="Remove interaction point"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border border-line/50 tone-panel-70 text-dim transition-colors hover:border-alert hover:text-alert"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <VectorField
              dense
              linkable={false}
              value={[px, py]}
              labels={['ΔX', 'ΔY']}
              min={-256}
              max={256}
              step={1}
              unit="px"
              defaultValue={[0, 0]}
              onChange={([x, y]) => patch(i, { x: Math.round(x), y: Math.round(y) })}
            />
          </div>
        )
      })}

      {new Set(points.map((p) => p.action)).size < points.length && (
        <span className="text-[11px] text-warn">Duplicate interaction action — the last matching point takes precedence.</span>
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
