import { registerNodeInspector } from '../../registry'
import { Field, INP } from '../../shared'

registerNodeInspector('character_setup', function CharacterSetupEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Prompt Placeholder">
        <input value={d.promptPlaceholder ?? ''} onChange={(e) => onPatchData({ promptPlaceholder: e.target.value })} placeholder="Name or concept…" className={INP} />
      </Field>
      <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
        <input type="checkbox" checked={d.allowPresets !== false} onChange={(e) => onPatchData({ allowPresets: e.target.checked })} />
        Allow picking an existing Character Sheet
      </label>
    </div>
  )
})
