import { VectorField, type Vec4, type VectorLinkMode } from '../../ui'

export type Sides = Vec4

export function SidesField({
  value,
  onChange,
  description,
  mode,
  onModeChange,
  min = 0,
  max = 256,
  step = 1
}: {
  value: Sides
  onChange: (next: Sides) => void
  description?: string
  mode?: VectorLinkMode
  onModeChange?: (next: VectorLinkMode) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <VectorField
      value={value}
      onChange={onChange}
      description={description}
      mode={mode}
      onModeChange={onModeChange}
      min={min}
      max={max}
      step={step}
      unit="px"
      pairs
    />
  )
}
