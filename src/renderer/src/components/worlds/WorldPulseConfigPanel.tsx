import { useMemo } from 'react'
import { Activity, RotateCcw } from 'lucide-react'
import {
  DEFAULT_WORLD_PULSE_CONFIG,
  renderStandaloneStageCue,
  renderWorldPulseDigest,
  type WorldBeat,
  type WorldPulseConfig,
  type WorldPulseScope
} from '@shared/game/worldPulse'
import { Button, Eyebrow, Field, Input, ScrubNumber, Segmented, Toggle } from '../ui'

const SCOPE_OPTIONS: { value: WorldPulseScope; label: string; hint: string }[] = [
  { value: 'relevant', label: 'Relevant', hint: 'Current Place, party/addressed actors, and world-level shifts' },
  { value: 'place', label: 'Current Place', hint: 'Only Beats at the active Place' },
  { value: 'all', label: 'All Beats', hint: 'Every Beat recorded on the save' },
  { value: 'off', label: 'Off', hint: 'Never inject World Pulse headlines automatically (pull-only via world_pulse)' }
]

const SAMPLE_BEATS: WorldBeat[] = [
  {
    seq: 41,
    at: Date.now() - 120_000,
    worldTime: 19 * 3600 + 20 * 60,
    placeKey: 'the_tavern',
    category: 'prop',
    actor: { kind: 'sheet', id: 'lyra', name: 'Lyra' },
    origin: { kind: 'user', asSheet: 'lyra' },
    summary: 'Pulled the dusty lever behind the bar'
  },
  {
    seq: 42,
    at: Date.now() - 60_000,
    worldTime: 19 * 3600 + 25 * 60,
    placeKey: 'the_tavern',
    category: 'place',
    actor: { kind: 'sheet', id: 'kraz', name: 'Kraz' },
    origin: { kind: 'agent', agentId: 'preview-agent', asSheet: 'kraz' },
    summary: 'Scorched the oak counter with fire breath'
  },
  {
    seq: 43,
    at: Date.now() - 10_000,
    worldTime: 19 * 3600 + 30 * 60,
    category: 'world_event',
    actor: { kind: 'faction', id: 'marauders', name: 'Red Marauders' },
    origin: { kind: 'world_sim', eventId: 'raid' },
    summary: 'Marauders blockaded the eastern road'
  }
]

/**
 * Editable, live-previewing presentation controls for `WorldPulse` & Standalone Place Stages.
 * Used both in global Settings and per-World settings (with optional Reset to Default / Global).
 */
export function WorldPulseConfigPanel({
  value,
  onChange,
  onReset,
  resetLabel = 'Reset defaults',
  title = 'World Pulse & Place Stage Presentation'
}: {
  value: WorldPulseConfig
  onChange: (next: WorldPulseConfig) => void
  onReset?: () => void
  resetLabel?: string
  title?: string
}) {
  const patch = (partial: Partial<WorldPulseConfig>) => onChange({ ...value, ...partial })

  const previewDigest = useMemo(
    () =>
      renderWorldPulseDigest(SAMPLE_BEATS, value, {
        viewerAgentId: 'preview-agent',
        currentPlaceKey: 'the_tavern',
        relevantActors: ['lyra', 'kraz']
      }),
    [value]
  )

  const previewStandalone = useMemo(
    () => renderStandaloneStageCue('The Rusty Flagon', value),
    [value]
  )

  return (
    <div className="flex flex-col gap-3 border border-line/50 tone-surface-60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-accent" />
          <Eyebrow>{title}</Eyebrow>
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<RotateCcw className="h-3 w-3" />}
          onClick={() => (onReset ? onReset() : onChange({ ...DEFAULT_WORLD_PULSE_CONFIG }))}
        >
          {resetLabel}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Field label="Pulse Scope">
          <Segmented<WorldPulseScope> value={value.scope} options={SCOPE_OPTIONS} onChange={(scope) => patch({ scope })} />
        </Field>
        <Field label="Max Beats / Turn">
          <div className="w-24">
            <ScrubNumber
              value={value.maxBeats}
              min={1}
              max={40}
              step={1}
              onChange={(maxBeats) => patch({ maxBeats: Math.max(1, Math.min(40, Math.round(maxBeats))) })}
            />
          </div>
        </Field>
        <Field label="Standalone Stage Cue">
          <div className="flex items-center gap-2 pt-1">
            <Toggle checked={value.showStandaloneCue} onChange={(showStandaloneCue) => patch({ showStandaloneCue })} />
            <span className="font-ui text-[11px] text-dim">Tell standalone chats the Place name</span>
          </div>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Field label="Header Line">
          <Input value={value.header} onChange={(e) => patch({ header: e.target.value })} />
        </Field>
        <Field label="Overflow Hint ({{count}})">
          <Input value={value.overflowHint} onChange={(e) => patch({ overflowHint: e.target.value })} />
        </Field>
        <Field label="Beat Line Template ({{seq}}, {{place}}, {{actor}}, {{origin}}, {{summary}}, {{time}})" className="sm:col-span-2">
          <Input value={value.lineTemplate} onChange={(e) => patch({ lineTemplate: e.target.value })} />
        </Field>
        {value.showStandaloneCue && (
          <Field label="Standalone Scene-Dressing Cue ({{placeName}})" className="sm:col-span-2">
            <Input value={value.standaloneCue} onChange={(e) => patch({ standaloneCue: e.target.value })} />
          </Field>
        )}
      </div>

      <div className="flex flex-col gap-1.5 border border-line/40 tone-well-60 p-2.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Live Agent Preview</span>
        <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-ink">
          {previewDigest ? previewDigest.text : '(World Pulse automatic digest is Off — agents pull via world_pulse)'}
        </pre>
        {previewStandalone && (
          <div className="border-t border-line/35 pt-1.5 font-mono text-[10.5px] text-dim">
            Standalone chat: {previewStandalone}
          </div>
        )}
      </div>
    </div>
  )
}
