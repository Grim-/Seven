import type { ReactNode } from 'react'
import { AUTHORITY_RANKS, ZONE_MOOD_PRESETS } from '@shared/game/components'
import type { WorldMutation } from '@shared/game/mutations'
import { BUILTIN_WEATHER_DEFS } from '@shared/game/weather'
import type { BrowseOption } from '../../ui'
import type { StoryboardLiveOptions } from './useStoryboardLiveOptions'

export interface MutationEditorProps<M extends WorldMutation = WorldMutation> {
  mut: M
  options: StoryboardLiveOptions
  onChange: (next: M) => void
}

export const COMPACT_INPUT =
  'h-7 w-full border border-line/55 tone-well-70 px-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none'

export const MOOD_OPTS: BrowseOption[] = ZONE_MOOD_PRESETS.map((m) => ({ value: m, label: m, group: 'Mood' }))
export const WEATHER_OPTS: BrowseOption[] = BUILTIN_WEATHER_DEFS.map((w) => ({ value: w.id, label: w.label, group: 'Weather' }))
export const STANCE_OPTS: BrowseOption[] = (['allied', 'friendly', 'neutral', 'unfriendly', 'hostile'] as const).map((s) => ({
  value: s,
  label: s,
  group: 'Stance'
}))
export const RANK_OPTS: BrowseOption[] = AUTHORITY_RANKS.map((r) => ({ value: r, label: r, group: 'Rank' }))

export function parseFlagVal(raw: string): string | number | boolean {
  const t = raw.trim()
  if (t === 'true') return true
  if (t === 'false') return false
  if (t !== '' && !Number.isNaN(Number(t))) return Number(t)
  return raw
}

export function MutField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="font-label text-[9px] font-bold caps-8 text-faint">{label}</span>
      {children}
    </div>
  )
}
