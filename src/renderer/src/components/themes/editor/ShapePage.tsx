import { SHADOW_BOUNDS, SHAPE_BOUNDS, type LookShadow, type LookShape } from '@shared/themeLook'
import { ScrubNumber } from '../../ui'
import { InspectorSection } from './InspectorSection'
import { withKey, type SectionProps } from './edit'

type Plain = Exclude<keyof LookShape, 'shadow'>

const CORNERS: { key: Plain; label: string; hint: string; step: number; unit: string }[] = [
  { key: 'notch', label: 'Cut', hint: 'Cut corner on panels and cards when frame is notched.', step: 1, unit: 'px' },
  { key: 'notchSm', label: 'Small', hint: 'Cut corner on chips and tiles.', step: 1, unit: 'px' },
  { key: 'radiusPanel', label: 'Panel', hint: 'Border radius on panels.', step: 1, unit: 'px' },
  { key: 'radiusControl', label: 'Ctrl', hint: 'Border radius on buttons and fields.', step: 1, unit: 'px' }
]

const SURFACE: { key: Plain; label: string; hint: string; step: number; unit?: string }[] = [
  { key: 'solidity', label: 'Solid', hint: 'Pushes translucent panels toward solid (0 = default, 1 = solid).', step: 0.05 },
  { key: 'blur', label: 'Blur', hint: 'Backdrop frosting behind panels and overlays. 0 disables it.', step: 1, unit: 'px' },
  { key: 'glow', label: 'Glow', hint: 'Strength of glows around accents and active states.', step: 0.05 }
]

const SHADOW: { key: keyof LookShadow; label: string; step: number; unit?: string }[] = [
  { key: 'y', label: 'Drop', step: 1, unit: 'px' },
  { key: 'blur', label: 'Soft', step: 1, unit: 'px' },
  { key: 'inset', label: 'Inner', step: 1, unit: 'px' },
  { key: 'strength', label: 'Alpha', step: 0.05 }
]

export function ShapePage({ draft, set, defaults }: SectionProps) {
  const shape = draft.shape
  const base = defaults.shape ?? {}
  const plain = (key: Plain, v: number | undefined) => set({ shape: withKey(shape, key, v) })
  const shadow = (key: keyof LookShadow, value: number | undefined) => {
    const from = shape.shadow ?? base.shadow
    set({ shape: { ...shape, shadow: value === undefined || !from ? undefined : { ...from, [key]: value } } })
  }
  return (
    <>
      <InspectorSection title="Corners">
        <div className="flex flex-wrap gap-1.5">
          {CORNERS.map((r) => (
            <div key={r.key} data-changed={shape[r.key] !== undefined}>
              <ScrubNumber
                label={r.label}
                title={r.hint}
                unit={r.unit}
                value={shape[r.key] ?? base[r.key] ?? SHAPE_BOUNDS[r.key].min}
                min={SHAPE_BOUNDS[r.key].min}
                max={SHAPE_BOUNDS[r.key].max}
                step={r.step}
                defaultValue={base[r.key]}
                onChange={(v) => plain(r.key, v === base[r.key] ? undefined : v)}
                className="w-28"
              />
            </div>
          ))}
        </div>
      </InspectorSection>
      <InspectorSection title="Surfaces">
        <div className="flex flex-wrap gap-1.5">
          {SURFACE.map((r) => (
            <div key={r.key} data-changed={shape[r.key] !== undefined}>
              <ScrubNumber
                label={r.label}
                title={r.hint}
                unit={r.unit}
                value={shape[r.key] ?? base[r.key] ?? SHAPE_BOUNDS[r.key].min}
                min={SHAPE_BOUNDS[r.key].min}
                max={SHAPE_BOUNDS[r.key].max}
                step={r.step}
                defaultValue={base[r.key]}
                onChange={(v) => plain(r.key, v === base[r.key] ? undefined : v)}
                className="w-28"
              />
            </div>
          ))}
        </div>
      </InspectorSection>
      <InspectorSection title="Panel shadow" hint="Drop and inner shadow under panels.">
        <div className="flex flex-wrap gap-1.5">
          {SHADOW.map((r) => (
            <div key={r.key} data-changed={shape.shadow?.[r.key] !== undefined}>
              <ScrubNumber
                label={r.label}
                unit={r.unit}
                value={shape.shadow?.[r.key] ?? base.shadow?.[r.key] ?? SHADOW_BOUNDS[r.key].min}
                min={SHADOW_BOUNDS[r.key].min}
                max={SHADOW_BOUNDS[r.key].max}
                step={r.step}
                defaultValue={base.shadow?.[r.key]}
                onChange={(v) => shadow(r.key, v === base.shadow?.[r.key] ? undefined : v)}
                className="w-28"
              />
            </div>
          ))}
        </div>
      </InspectorSection>
    </>
  )
}
