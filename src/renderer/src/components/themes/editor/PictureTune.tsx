import type { PictureOptions } from '../../data/PicturePicker'
import { PictureField } from '../../pictures/PictureField'
import { useData } from '../../../store/data'
import { formatBytes } from '../../../lib/format'
import { PropRow } from './InspectorSection'

export function PictureTune({
  label,
  value,
  options,
  onChange,
  hint
}: {
  label: string
  hint?: string
  value: string | undefined
  options: PictureOptions
  onChange: (id: string | undefined) => void
}) {
  const size = useData((s) => (value ? s.assets.find((a) => a.id === value)?.size : undefined))
  return (
    <PropRow label={label} changed={value !== undefined} onReset={() => onChange(undefined)} hint={hint}>
      <span className="flex flex-wrap items-center gap-1.5">
        <PictureField value={value ?? null} options={options} onChange={(id) => onChange(id ?? undefined)} />
        {size !== undefined && <span className="font-data text-[10.5px] text-faint">{formatBytes(size)}</span>}
      </span>
    </PropRow>
  )
}
