import { useMemo } from 'react'
import { SEVEN_THEME, THEME_SOUNDS, type ThemeSoundEvent } from '@shared/theme'
import { ScrubNumber, Select } from '../../ui'
import { useData } from '../../../store/data'
import { InspectorSection, PropRow } from './InspectorSection'
import type { SectionProps } from './edit'

const SOUND_LABELS: Record<ThemeSoundEvent, string> = { reply: 'Reply finishes', reminder: 'Reminder fires', ask: 'Seven asks something' }

export function SoundPage({ draft, set }: SectionProps) {
  const assets = useData((s) => s.assets)
  const sounds = useMemo(() => assets.filter((a) => a.kind === 'audio'), [assets])
  const soundOptions = [{ value: '', label: 'None' }, ...sounds.map((a) => ({ value: a.id, label: a.name }))]
  return (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-3 lg:grid-cols-2">
      <InspectorSection title="Music">
        <PropRow label="Volume" hint="Relative to the taskbar volume." changed={draft.volume !== SEVEN_THEME.volume} onReset={() => set({ volume: SEVEN_THEME.volume })}>
          <ScrubNumber
            value={Math.round(draft.volume * 100)}
            min={0}
            max={100}
            unit="%"
            defaultValue={Math.round(SEVEN_THEME.volume * 100)}
            onChange={(v) => set({ volume: v / 100 })}
            className="w-28"
          />
        </PropRow>
        <PropRow label="Tracks" hint="Loop in order." changed={draft.music.length > 0} onReset={() => set({ music: [] })} stack>
          <div className="max-h-56 w-full overflow-y-auto border border-line/35 p-1.5">
            {!sounds.length && <div className="px-1 text-[11.5px] text-faint">No audio files in Data yet.</div>}
            {sounds.map((a) => (
              <label key={a.id} className="flex items-center gap-2 px-1 py-0.5 text-[12px] text-ink/85 hover:tone-well-40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.music.includes(a.id)}
                  onChange={(e) => set({ music: e.target.checked ? [...draft.music, a.id] : draft.music.filter((m) => m !== a.id) })}
                  className="accent-[var(--color-accent)]"
                />
                <span className="truncate">{a.name}</span>
              </label>
            ))}
          </div>
        </PropRow>
      </InspectorSection>

      <InspectorSection title="Event sounds">
        {THEME_SOUNDS.map((k) => (
          <PropRow key={k} label={SOUND_LABELS[k]} changed={draft.sounds[k] !== null} onReset={() => set({ sounds: { ...draft.sounds, [k]: null } })}>
            <span className="w-52">
              <Select value={draft.sounds[k] ?? ''} options={soundOptions} onChange={(v) => set({ sounds: { ...draft.sounds, [k]: v || null } })} />
            </span>
          </PropRow>
        ))}
      </InspectorSection>
    </div>
  )
}
