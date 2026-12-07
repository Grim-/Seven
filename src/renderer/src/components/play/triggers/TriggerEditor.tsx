import type { ParamSchema } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { TriggerDef } from '@shared/game/triggers'
import { shapeBounds, type ShapeForm } from '@shared/shapes'
import { EntityPieces } from '../../game/EntityPieces'
import { FlagSelect } from '../../game/FlagSelect'
import { ParamTokens } from '../../game/ParamTokens'
import { TriggerStoryboardTab } from '../../maps/TriggerStoryboardTab'
import { Eyebrow, Field, FieldGrid, SaveState, useAutosavedState } from '../../ui'

const COMMON: ParamSchema = {
  name: { label: 'Name', kind: 'text', default: '', description: 'Shown when the pointer is over it.' },
  fires: {
    label: 'Starts',
    kind: 'choice',
    choices: ['enter', 'interact'],
    default: 'interact',
    description: 'enter: when a character walks in. interact: when you click it.'
  },
  once: { label: 'Once only', kind: 'flag', default: false, description: 'After it has happened once in a save, it is gone.' },
  width: { label: 'Width', kind: 'number', default: 64, min: 4, description: 'Width of the area in map pixels.' },
  height: { label: 'Height', kind: 'number', default: 64, min: 4, description: 'Height of the area in map pixels.' },
  needsItem: { label: 'Needs an item', kind: 'template', templateKind: ITEM_TEMPLATES, default: '', description: 'The character must carry this item.' }
}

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
  const common = {
    name: t.name,
    fires: t.fires,
    once: t.once,
    needsItem: t.needsItem,
    width: Math.round(b.w),
    height: Math.round(b.h)
  }

  const setCommon = (v: Record<string, unknown>) =>
    state.set({
      ...t,
      name: String(v.name),
      fires: v.fires === 'enter' ? 'enter' : 'interact',
      once: v.once === true,
      needsItem: String(v.needsItem),
      shape:
        Number(v.width) !== common.width || Number(v.height) !== common.height
          ? resized(t.shape, Number(v.width), Number(v.height))
          : t.shape
    })

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Eyebrow>When it happens</Eyebrow>
          <span className="flex-1" />
          <SaveState status={state.status} error={state.error} />
        </div>
        <ParamTokens schema={COMMON} values={common} onChange={setCommon} />
        <FieldGrid dense>
          <Field label="Needs a flag" tip="A flag another trigger set in this save.">
            <FlagSelect
              world={world}
              value={t.needsFlag}
              onChange={(f) => state.set({ ...t, needsFlag: f ?? '' })}
              placeholder="None"
            />
          </Field>
          <Field label="Hidden while flag set">
            <FlagSelect
              world={world}
              value={t.hiddenIfFlag ?? ''}
              onChange={(f) => state.set({ ...t, hiddenIfFlag: f || undefined })}
              placeholder="None"
            />
          </Field>
          <Field label="Sets a flag" tip="A flag this sets in the save when it happens.">
            <FlagSelect
              world={world}
              value={t.setsFlag}
              onChange={(f) => state.set({ ...t, setsFlag: f ?? '' })}
              placeholder="None"
            />
          </Field>
        </FieldGrid>
      </section>

      <section className="flex flex-col gap-3 border-t border-line/50 pt-4">
        <Eyebrow className="text-tint-purple">Storyboard</Eyebrow>
        <TriggerStoryboardTab trigger={t} world={world} onChange={state.set} />
      </section>

      <section className="flex flex-col gap-3 border-t border-line/50 pt-4">
        <Eyebrow>As a thing in the game</Eyebrow>
        <EntityPieces value={t.comps} onChange={(comps) => state.set({ ...t, comps })} />
      </section>
    </div>
  )
}
