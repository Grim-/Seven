import { Zap } from 'lucide-react'
import type { TriggerDef, TriggerFires } from '@shared/game/triggers'
import { shapeBounds, type ShapeForm } from '@shared/shapes'
import { TriggerConditionsSection } from '../../maps/TriggerConditionsSection'
import { TriggerTargetsSection } from '../../maps/TriggerTargetsSection'
import { Eyebrow, Field, Input, OptionTile, SaveState, Segmented, VectorField, useAutosavedState } from '../../ui'

const FIRES: { value: TriggerFires; label: string }[] = [
  { value: 'enter', label: 'Step in' },
  { value: 'exit', label: 'Step out' },
  { value: 'interact', label: 'Interact' }
]

function resized(shape: ShapeForm, w: number, h: number): ShapeForm {
  const b = shapeBounds(shape)
  return { kind: 'box', x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h }
}

export function TriggerEditor({
  start,
  world,
  onSave
}: {
  start: TriggerDef
  world: string
  onSave: (next: TriggerDef) => Promise<unknown>
}) {
  const state = useAutosavedState<TriggerDef>(start, onSave)
  const t = state.value
  const b = shapeBounds(t.shape)

  return (
    <div className="flex flex-col gap-5 font-ui">
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Eyebrow>Zone</Eyebrow>
          <span className="flex-1" />
          <SaveState status={state.status} error={state.error} />
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field label="Name">
            <Input value={t.name} onChange={(e) => state.set({ ...t, name: e.target.value })} />
          </Field>
          <Field label="Fires on">
            <Segmented value={t.fires} options={FIRES} onChange={(fires) => state.set({ ...t, fires })} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field label="Size">
            <VectorField
              value={[Math.round(b.w), Math.round(b.h)]}
              labels={['W', 'H']}
              min={16}
              max={16384}
              step={16}
              proportional
              onChange={([w, h]) => state.set({ ...t, shape: resized(t.shape, Math.max(16, Math.round(w)), Math.max(16, Math.round(h))) })}
            />
          </Field>
          <OptionTile
            icon={<Zap />}
            title="Once per save"
            hint="Deactivates after firing once."
            checked={t.once}
            onChange={(once) => state.set({ ...t, once })}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3 border-t border-line/50 pt-4">
        <Eyebrow>Conditions</Eyebrow>
        <TriggerConditionsSection
          title={t.name}
          value={t.conditions}
          onChange={(conditions) => state.set({ ...t, conditions })}
          studioButton={false}
        />
      </section>

      <section className="flex flex-col gap-3 border-t border-line/50 pt-4">
        <Eyebrow className="text-accent">Targets</Eyebrow>
        <TriggerTargetsSection trigger={t} world={world} onChange={state.set} />
      </section>
    </div>
  )
}
