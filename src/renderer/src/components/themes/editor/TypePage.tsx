import { useState } from 'react'
import { CASE_NAMES, LETTERING_BOUNDS, TYPE_BOUNDS, TYPE_FONT_NAMES, TYPE_NAMES, VARIANT_NAMES, type LookType, type TypeFont, type TypeRole } from '@shared/themeLook'
import { ScrubNumber, Select } from '../../ui'
import { cn } from '../../../lib/cn'
import { ChoiceTune } from './ChoiceTune'
import { RangeTune } from './RangeTune'
import { InspectorSection } from './InspectorSection'
import { withKey, type SectionProps } from './edit'

export function TypeRoleFields({ role, label, draft, set, defaults }: SectionProps & { role: TypeRole; label: string }) {
  const style = draft.type[role] ?? {}
  const base = defaults.type?.[role] ?? {}
  const change = (patch: Partial<LookType>) => {
    const next: LookType = { ...style, ...patch }
    for (const k of Object.keys(next) as (keyof LookType)[]) if (next[k] === undefined) delete next[k]
    set({ type: withKey(draft.type, role, Object.keys(next).length ? next : null) })
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 border-b border-line/20 pb-1">
        <span className={`type-${role} min-w-0 truncate text-ink`}>{label} · 0123</span>
        <Select
          value={style.font ?? base.font ?? 'inherit'}
          options={TYPE_FONT_NAMES.map((f) => ({ value: f.id, label: f.label }))}
          onChange={(v) => change({ font: v as TypeFont })}
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5" data-changed={style.size !== undefined || style.weight !== undefined || style.tracking !== undefined}>
        <ScrubNumber
          label="Size"
          unit="px"
          value={style.size ?? base.size ?? TYPE_BOUNDS.size.min}
          min={TYPE_BOUNDS.size.min}
          max={TYPE_BOUNDS.size.max}
          step={0.5}
          defaultValue={base.size}
          onChange={(v) => change({ size: v === base.size ? undefined : v })}
        />
        <ScrubNumber
          label="Wt"
          value={style.weight ?? base.weight ?? TYPE_BOUNDS.weight.min}
          min={TYPE_BOUNDS.weight.min}
          max={TYPE_BOUNDS.weight.max}
          step={100}
          defaultValue={base.weight}
          onChange={(v) => change({ weight: v === base.weight ? undefined : v })}
        />
        <ScrubNumber
          label="Trk"
          unit="em"
          value={style.tracking ?? base.tracking ?? 0}
          min={TYPE_BOUNDS.tracking.min}
          max={TYPE_BOUNDS.tracking.max}
          step={0.01}
          defaultValue={base.tracking}
          onChange={(v) => change({ tracking: v === base.tracking ? undefined : v })}
        />
      </div>
      <ChoiceTune label="Case" value={style.case} fallback={base.case} options={CASE_NAMES} onChange={(v) => change({ case: v })} />
      <ChoiceTune label="Capitals" value={style.variant} fallback={base.variant} options={VARIANT_NAMES} onChange={(v) => change({ variant: v })} />
    </div>
  )
}

const TYPE_LABEL = new Map(TYPE_NAMES.map((t) => [t.id, t.label]))

export function TypeRolePicker({
  roles,
  draft,
  set,
  defaults
}: SectionProps & { roles: readonly TypeRole[] }) {
  const [active, setActive] = useState<TypeRole>(roles[0] ?? 'label')
  const selected = roles.includes(active) ? active : roles[0]
  if (!selected) return null
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap gap-1">
        {roles.map((r) => {
          const edited = Boolean(draft.type[r])
          return (
            <button
              key={r}
              type="button"
              onClick={() => setActive(r)}
              className={cn(
                'flex items-center gap-1 border px-2 py-0.5 font-ui text-[11px] transition-colors cursor-pointer',
                selected === r
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/40 text-dim hover:border-line hover:text-ink'
              )}
            >
              {edited && <span className="h-1.5 w-1.5 bg-accent" />}
              {TYPE_LABEL.get(r) ?? r}
            </button>
          )
        })}
      </div>
      <TypeRoleFields role={selected} label={TYPE_LABEL.get(selected) ?? selected} draft={draft} set={set} defaults={defaults} />
    </div>
  )
}

export function TypePage(props: SectionProps) {
  const { draft, set, defaults } = props
  const lettering = draft.lettering
  const base = defaults.lettering ?? {}
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <InspectorSection title="Lettering" hint="Global text adjustments.">
        <RangeTune
          label="Capitals spacing"
          hint="Multiplier for letter spacing on uppercase labels. 0 disables it."
          value={lettering.capsSpacing}
          fallback={base.capsSpacing ?? 1}
          bounds={LETTERING_BOUNDS.capsSpacing}
          step={0.05}
          onChange={(v) => set({ lettering: withKey(lettering, 'capsSpacing', v) })}
        />
        <RangeTune
          label="Size balance"
          hint="Normalises x-height across different font families."
          value={lettering.sizeAdjust}
          fallback={base.sizeAdjust ?? 0.5}
          bounds={LETTERING_BOUNDS.sizeAdjust}
          step={0.01}
          onChange={(v) => set({ lettering: withKey(lettering, 'sizeAdjust', v) })}
        />
      </InspectorSection>
      <InspectorSection title="Text styles" hint="Pick a role to edit its font, size, weight and case.">
        <TypeRolePicker roles={TYPE_NAMES.map((t) => t.id)} {...props} />
      </InspectorSection>
    </div>
  )
}
