import { Eye, EyeOff } from 'lucide-react'
import { BrowsePick, SettingRow, Toggle } from '../../ui'
import type { useProjector } from '../useProjector'

export function ProjectorField({
  projector,
  enabled,
  onToggleEnabled
}: {
  projector: ReturnType<typeof useProjector>
  enabled?: boolean
  onToggleEnabled?: (on: boolean) => void
}) {
  const { state } = projector
  if (!state) return null
  const options = state.options.map((p) => ({ value: p.id, label: p.name, group: 'Vision adapters (mmproj)' }))
  const hasAdapter = Boolean(state.choice)
  const isOn = enabled !== false
  return (
    <SettingRow
      label="Vision adapter"
      hint={`The mmproj file that lets this model see images. Toggle it off to reclaim VRAM without forgetting the selected file.${state.auto ? ' Auto-matched from the same folder.' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <BrowsePick
          value={state.choice}
          options={options}
          placeholder="None"
          clearable
          searchable={options.length > 4}
          onChange={(v) => projector.pick(v)}
          className="h-7 w-72 text-[12px]"
          popoverClassName="w-[min(28rem,92vw)] p-2.5"
        />
        {hasAdapter && onToggleEnabled && (
          <div className="flex items-center gap-1.5 border border-line/50 tone-well-40 px-2 py-1">
            {isOn ? <Eye className="h-3.5 w-3.5 text-accent" /> : <EyeOff className="h-3.5 w-3.5 text-faint" />}
            <Toggle checked={isOn} onChange={onToggleEnabled} label={isOn ? 'Active' : 'Off (saves VRAM)'} />
          </div>
        )}
      </div>
    </SettingRow>
  )
}

