import { ScrubNumber } from '../../ui'
import { registerSettingControl, type SettingControlProps } from '../controls'

function RangeControl({ spec, value, onChange }: SettingControlProps) {
  const n = Number(value)
  return (
    <ScrubNumber
      label={spec.label}
      value={Number.isFinite(n) ? n : Number(spec.default ?? 0)}
      min={spec.min ?? 0}
      max={spec.max ?? 100}
      step={spec.step ?? 1}
      defaultValue={typeof spec.default === 'number' ? spec.default : undefined}
      title={spec.hint}
      onChange={onChange}
    />
  )
}

registerSettingControl('range', RangeControl)
