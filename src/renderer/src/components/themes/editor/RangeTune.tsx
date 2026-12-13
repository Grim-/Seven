import type { Bounds } from '@shared/themeLook'
import { ScrubNumber } from '../../ui'
import { PropRow } from './InspectorSection'

export function RangeTune({
  label,
  hint,
  unit,
  value,
  fallback,
  bounds,
  step,
  onChange
}: {
  label: string
  hint?: string
  unit?: string
  value: number | undefined
  fallback: number | undefined
  bounds: Bounds
  step: number
  onChange: (v: number | undefined) => void
}) {
  return (
    <PropRow label={label} hint={hint} changed={value !== undefined} onReset={() => onChange(undefined)}>
      <ScrubNumber
        value={value ?? fallback ?? bounds.min}
        min={bounds.min}
        max={bounds.max}
        step={step}
        unit={unit}
        defaultValue={fallback}
        onChange={onChange}
        className="w-28"
      />
    </PropRow>
  )
}
