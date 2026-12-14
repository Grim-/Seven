import type { ToolChoiceMode } from '@shared/types'
import { BrowsePick, Field, type BrowseOption } from '../ui'

const TOOL_CHOICE_LABELS: Record<ToolChoiceMode, string> = {
  auto: 'Auto (Model decides)',
  force_reason: 'Force Reason (Deliberate first)',
  required: 'Require Tool (Any tool first)',
  none: 'No Tools (Pure chat)'
}

const TOOL_CHOICE_OPTIONS: BrowseOption[] = [
  { value: 'auto', label: 'Auto', group: 'Tool Execution Mode', note: 'Model decides when to call tools' },
  { value: 'force_reason', label: 'Force Reason', group: 'Tool Execution Mode', note: 'Deliberate before calling tools' },
  { value: 'required', label: 'Require Tool', group: 'Tool Execution Mode', note: 'Must call at least one tool first' },
  { value: 'none', label: 'No Tools', group: 'Tool Execution Mode', note: 'Pure chat — tools disabled' }
]

export function toolChoiceLabel(mode: ToolChoiceMode): string {
  return TOOL_CHOICE_LABELS[mode] ?? TOOL_CHOICE_LABELS.auto
}

export function ToolChoiceSelect({
  value,
  fallback,
  hint,
  onChange
}: {
  value: ToolChoiceMode | null
  fallback: string
  hint?: string
  onChange: (mode: ToolChoiceMode | null) => void
}) {
  return (
    <Field label="Tool Execution Mode" hint={hint}>
      <BrowsePick
        value={value}
        options={TOOL_CHOICE_OPTIONS}
        placeholder={`Default: ${fallback}`}
        clearable
        searchable={false}
        onChange={(v) => onChange((v || null) as ToolChoiceMode | null)}
        className="h-8 text-[12px]"
        popoverClassName="w-72 p-2"
      />
    </Field>
  )
}
