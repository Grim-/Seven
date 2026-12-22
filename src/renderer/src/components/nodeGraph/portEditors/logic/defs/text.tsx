import { InlineEdit } from '../../../../ui'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

/** Text, or a pick when the input lists its choices. Signals use it too. */
function TextPortEditor({ spec, value, onChange }: PortEditorProps) {
  const current = refShown(spec, value)
  if (spec.choices?.length) {
    return (
      <PortPick
        spec={spec}
        value={current}
        options={spec.choices.map((c) => ({ value: c.value, label: c.label, group: spec.label }))}
        onChange={onChange}
      />
    )
  }
  return (
    <div className="w-32">
      <InlineEdit
        value={current}
        placeholder={spec.hint ?? spec.label}
        onSave={(next) => onChange(next)}
        className="h-6 border border-line/50 tone-well-60 px-1.5 text-[11px]"
      />
    </div>
  )
}

registerPortEditor({ id: 'text', component: TextPortEditor })
