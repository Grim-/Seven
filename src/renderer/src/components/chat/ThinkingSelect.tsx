import { useMemo } from 'react'
import { THINKING_LEVELS, type ThinkingLevel } from '@shared/types'
import { BrowsePick, Field, type BrowseOption } from '../ui'
import { THINKING_HINTS, thinkingLabel } from '../../lib/thinking'

export function ThinkingSelect({
  value,
  fallback,
  hint,
  onChange
}: {
  value: ThinkingLevel | null
  fallback: string
  hint?: string
  onChange: (level: ThinkingLevel | null) => void
}) {
  const options = useMemo<BrowseOption[]>(
    () =>
      THINKING_LEVELS.map((l) => ({
        value: l,
        label: thinkingLabel(l),
        group: 'Thinking level',
        note: THINKING_HINTS[l]
      })),
    []
  )
  return (
    <Field label="Thinking" hint={hint}>
      <BrowsePick
        value={value}
        options={options}
        placeholder={`Default: ${fallback}`}
        clearable
        searchable={false}
        onChange={(v) => onChange((v || null) as ThinkingLevel | null)}
        className="h-8 text-[12px]"
        popoverClassName="w-72 p-2"
      />
    </Field>
  )
}
