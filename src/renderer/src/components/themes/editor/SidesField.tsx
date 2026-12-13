import { VectorField, type Vec4 } from '../../ui'

export type Sides = Vec4

export function SidesField({
  value,
  onChange,
  min = 0,
  max = 256,
  step = 1
}: {
  value: Sides
  onChange: (next: Sides) => void
  min?: number
  max?: number
  step?: number
}) {
  return <VectorField value={value} onChange={onChange} min={min} max={max} step={step} unit="px" pairs />
}
