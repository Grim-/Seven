import { BrowsePick, type BrowseOption } from '../../../ui'
import { shownValue, type PortEditorProps } from '../registry'

export const strOf = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)

/** What an unwired ref-like port shows: what it stores, else its default's id. */
export const refShown = (spec: PortEditorProps['spec'], value: unknown): string => {
  const shown = shownValue(spec)
  const fallback = shown?.kind === 'ref' ? shown.id : shown?.kind === 'string' ? shown.value : ''
  return strOf(value, fallback)
}

/** A searchable pick from a list, sized for a port row. */
export function PortPick({
  spec,
  value,
  options,
  onChange,
  clearable
}: {
  spec: PortEditorProps['spec']
  value: string
  options: BrowseOption[]
  onChange: (next: string) => void
  clearable?: boolean
}) {
  return (
    <div className="w-36">
      <BrowsePick
        value={value || null}
        options={options}
        placeholder={spec.hint ?? spec.label}
        searchable
        clearable={clearable}
        onChange={(next) => onChange(next ?? '')}
      />
    </div>
  )
}
