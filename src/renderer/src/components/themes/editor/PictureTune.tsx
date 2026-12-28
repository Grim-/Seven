import type { PictureOptions } from '../../data/PicturePicker'
import { PictureField } from '../../pictures/PictureField'
import { PropRow } from './InspectorSection'

export function PictureTune({
  label,
  value,
  options,
  onChange,
  hint,
  disabled = false
}: {
  label: string
  hint?: string
  value: string | undefined
  options: PictureOptions
  onChange: (id: string | undefined) => void
  disabled?: boolean
}) {
  return (
    <PropRow label={label} changed={value !== undefined} onReset={() => onChange(undefined)} hint={hint}>
      <PictureField
        compact
        label={label}
        disabled={disabled}
        value={value ?? null}
        options={options}
        onChange={(id) => onChange(id ?? undefined)}
      />
    </PropRow>
  )
}
