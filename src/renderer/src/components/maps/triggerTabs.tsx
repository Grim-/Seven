import { Crosshair, Flag, GitBranch, Zap } from 'lucide-react'
import type { TriggerDef, TriggerFires } from '@shared/game/triggers'
import type { ObjectLayerData } from '@shared/maps'
import { shapeBounds, type ShapeForm } from '@shared/shapes'
import { InteractionPoints } from '../game/InteractionPoints'
import { Button, Field, OptionTile, Segmented, VectorField } from '../ui'
import type { InspectorTab } from './InspectorShell'
import { useMapPointPick } from './mapPointPick'
import { TriggerConditionsSection } from './TriggerConditionsSection'
import { TriggerTargetsSection } from './TriggerTargetsSection'

const FIRES: { value: TriggerFires; label: string }[] = [
  { value: 'enter', label: 'Step in' },
  { value: 'exit', label: 'Step out' },
  { value: 'interact', label: 'Interact' }
]

function movedTo(shape: ShapeForm, x: number, y: number): ShapeForm {
  const b = shapeBounds(shape)
  if (shape.kind === 'box') return { ...shape, x, y }
  const dx = x - b.x
  const dy = y - b.y
  return { kind: 'outline', points: shape.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
}

function resized(shape: ShapeForm, w: number, h: number): ShapeForm {
  const b = shapeBounds(shape)
  return { kind: 'box', x: Math.round(b.x + b.w / 2 - w / 2), y: Math.round(b.y + b.h / 2 - h / 2), w, h }
}

export function triggerTabs(
  trigger: TriggerDef,
  world: string,
  onChange: (next: TriggerDef) => void,
  onFlush?: () => void,
  mapObjects: ObjectLayerData[] = []
): InspectorTab[] {
  const b = shapeBounds(trigger.shape)
  const set = (patch: Partial<TriggerDef>) => onChange({ ...trigger, ...patch })

  return [
    {
      id: 'targets',
      label: 'Targets',
      icon: <GitBranch />,
      count: trigger.targets.length || undefined,
      body: (
        <TriggerTargetsSection
          trigger={trigger}
          world={world}
          mapObjects={mapObjects}
          onChange={onChange}
          onFlush={onFlush}
        />
      )
    },
    {
      id: 'conditions',
      label: 'Conditions',
      icon: <Flag />,
      count: trigger.conditions.length || undefined,
      body: (
        <TriggerConditionsSection
          title={trigger.name}
          value={trigger.conditions}
          onChange={(conditions) => set({ conditions })}
        />
      )
    },
    {
      id: 'trigger',
      label: 'Zone',
      icon: <Zap />,
      body: (
        <div className="flex flex-col gap-3">
          <Field label="Fires on">
            <Segmented value={trigger.fires} options={FIRES} onChange={(fires) => set({ fires })} />
          </Field>
          {trigger.fires === 'interact' && (
            <InteractionPoints
              value={trigger.interactionPoints}
              actions={['trigger']}
              origin={{ x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }}
              onChange={(interactionPoints) => set({ interactionPoints })}
            />
          )}
          <div className="flex items-center justify-between gap-2 border border-line/45 tone-well-40 px-2.5 py-1.5">
            <span className="font-data text-[11px] text-dim">
              At {Math.round(b.x)}, {Math.round(b.y)}
            </span>
            <Button
              size="sm"
              variant="secondary"
              icon={<Crosshair className="h-3 w-3 text-accent" />}
              onClick={() =>
                useMapPointPick.getState().arm({
                  label: `${trigger.name} position`,
                  origin: { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) },
                  onPick: (at) =>
                    set({
                      shape: movedTo(trigger.shape, Math.max(0, Math.round(at.x - b.w / 2)), Math.max(0, Math.round(at.y - b.h / 2)))
                    })
                })
              }
            >
              Move on map
            </Button>
          </div>
          <Field label="Size">
            <VectorField
              value={[Math.round(b.w), Math.round(b.h)]}
              labels={['W', 'H']}
              min={16}
              max={16384}
              step={16}
              proportional
              dense
              onChange={([w, h]) => set({ shape: resized(trigger.shape, Math.max(16, Math.round(w)), Math.max(16, Math.round(h))) })}
            />
          </Field>
          <OptionTile
            icon={<Zap />}
            title="Once per save"
            hint="Deactivates automatically after firing once in a playthrough."
            checked={trigger.once}
            onChange={(once) => set({ once })}
          />
        </div>
      )
    }
  ]
}
