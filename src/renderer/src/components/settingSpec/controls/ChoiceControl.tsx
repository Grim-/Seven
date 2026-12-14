import { BrowsePick, Field, Segmented } from '../../ui'
import { registerSettingControl, type SettingControlProps } from '../controls'

function ChoiceControl({ spec, value, onChange }: SettingControlProps) {
  const options = spec.options ?? []
  const current = String(value)
  const shortInline = options.length <= 4 && options.every((o) => o.label.length <= 12)
  return (
    <Field label={spec.label} hint={spec.hint}>
      {shortInline ? (
        <Segmented value={current} options={options} onChange={onChange} wrap />
      ) : (
        <BrowsePick
          value={current}
          options={options.map((o) => ({ value: o.value, label: o.label, group: spec.label }))}
          clearable={false}
          placeholder={`Pick ${spec.label.toLowerCase()}…`}
          onChange={(next) => next && onChange(next)}
        />
      )}
    </Field>
  )
}

registerSettingControl('choice', ChoiceControl)
