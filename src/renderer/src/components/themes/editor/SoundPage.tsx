import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Play, Square } from 'lucide-react'
import { SEVEN_THEME, THEME_SOUNDS, type ThemeSoundEvent } from '@shared/theme'
import { BrowsePick, Button, ScrubNumber } from '../../ui'
import { useData } from '../../../store/data'
import { assetUrlOf } from '../../../lib/assetSource'
import { noteFailure } from '../../../store/problems'
import { cn } from '../../../lib/cn'
import { InspectorSection, PropRow } from './InspectorSection'
import { matchesSectionQuery } from './searchIndex'
import type { SectionProps } from './edit'

const SOUND_LABELS: Record<ThemeSoundEvent, string> = {
  reply: 'Reply finishes',
  reminder: 'Reminder fires',
  ask: 'Seven asks something'
}

export function SoundPage({ draft, set, readOnly = false, query }: SectionProps) {
  const assets = useData((s) => s.assets)
  const sounds = useMemo(() => assets.filter((a) => a.kind === 'audio'), [assets])
  const soundOptions = useMemo(
    () => [
      { value: '', label: 'None', group: 'Audio' },
      ...sounds.map((a) => ({ value: a.id, label: a.name, group: 'Audio' }))
    ],
    [sounds]
  )

  const [playingId, setPlayingId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    setPlayingId(null)
  }

  useEffect(() => stopPreview, [])

  const togglePreview = (id: string) => {
    if (playingId === id) {
      stopPreview()
      return
    }
    stopPreview()
    setPlayingId(id)
    void assetUrlOf(id)
      .then((url) => {
        if (!url) {
          setPlayingId(null)
          return
        }
        const el = new Audio(url)
        el.volume = Math.max(0.05, Math.min(1, draft.volume))
        el.onended = () => setPlayingId((cur) => (cur === id ? null : cur))
        audioRef.current = el
        return el.play()
      })
      .catch((err) => {
        setPlayingId(null)
        noteFailure('audio', 'Could not play sound preview')(err)
      })
  }

  const showMusic = matchesSectionQuery(query, 'music audio volume track loop sound')
  const showEvents = matchesSectionQuery(query, 'event sounds sfx reply reminder ask notification audio')

  if (!showMusic && !showEvents) return null

  return (
    <>
      {showMusic && (
        <InspectorSection title="Music">
          <PropRow
            label="Volume"
            hint="Relative to the taskbar volume."
            changed={draft.volume !== SEVEN_THEME.volume}
            onReset={() => !readOnly && set({ volume: SEVEN_THEME.volume })}
          >
            <ScrubNumber
              value={Math.round(draft.volume * 100)}
              min={0}
              max={100}
              unit="%"
              defaultValue={Math.round(SEVEN_THEME.volume * 100)}
              onChange={(v) => !readOnly && set({ volume: v / 100 })}
              className="w-28"
            />
          </PropRow>
          <PropRow
            label="Tracks"
            hint="Loop in order."
            changed={draft.music.length > 0}
            onReset={() => !readOnly && set({ music: [] })}
            stack
          >
            <div className="flex max-h-52 w-full flex-col gap-0.5 overflow-y-auto border border-line/35 p-1">
              {!sounds.length && <div className="px-1.5 py-1 text-[11.5px] text-faint">No audio files in Data yet.</div>}
              {sounds.map((a) => {
                const picked = draft.music.includes(a.id)
                const playing = playingId === a.id
                return (
                  <div
                    key={a.id}
                    className={cn(
                      'flex items-center gap-1.5 border px-1.5 py-1 transition-colors',
                      picked ? 'border-accent/60 tone-well-60 text-ink' : 'border-transparent text-ink/85 hover:tone-well-40'
                    )}
                  >
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        !readOnly &&
                        set({ music: picked ? draft.music.filter((m) => m !== a.id) : [...draft.music, a.id] })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer disabled:cursor-default"
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center border',
                          picked ? 'border-accent bg-accent text-on-accent' : 'border-line/50'
                        )}
                      >
                        {picked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate font-ui text-[11.5px]">{a.name}</span>
                    </button>
                    <Button
                      size="sm"
                      variant={playing ? 'primary' : 'ghost'}
                      icon={playing ? <Square /> : <Play />}
                      title={playing ? 'Stop preview' : `Preview ${a.name}`}
                      onClick={() => togglePreview(a.id)}
                    />
                  </div>
                )
              })}
            </div>
          </PropRow>
        </InspectorSection>
      )}

      {showEvents && (
        <InspectorSection title="Event sounds">
          {THEME_SOUNDS.map((k) => {
            const picked = draft.sounds[k]
            const playing = Boolean(picked && playingId === picked)
            return (
              <PropRow
                key={k}
                label={SOUND_LABELS[k]}
                changed={picked !== null}
                onReset={() => !readOnly && set({ sounds: { ...draft.sounds, [k]: null } })}
              >
                <div className="flex w-full min-w-0 items-center gap-1">
                  <div className="min-w-0 flex-1">
                    <BrowsePick
                      value={picked ?? ''}
                      placeholder="None"
                      disabled={readOnly}
                      clearable={false}
                      options={soundOptions}
                      onChange={(v) => !readOnly && set({ sounds: { ...draft.sounds, [k]: v || null } })}
                    />
                  </div>
                  {picked && (
                    <Button
                      size="sm"
                      variant={playing ? 'primary' : 'ghost'}
                      icon={playing ? <Square /> : <Play />}
                      title={playing ? 'Stop preview' : 'Preview sound'}
                      onClick={() => togglePreview(picked)}
                    />
                  )}
                </div>
              </PropRow>
            )
          })}
        </InspectorSection>
      )}
    </>
  )
}
