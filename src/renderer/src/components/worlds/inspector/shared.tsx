import type { ReactNode } from 'react'
import { ImagePlus } from 'lucide-react'
import { ZONE_MOOD_PRESETS } from '@shared/game/components'
import type { Storyboard, StoryCompareOp, StoryNode, StoryNodeData } from '@shared/game/storyboards'
import { BUILTIN_WEATHER_DEFS } from '@shared/game/weather'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu } from '../../play/stageVisuals'
import type { BrowseOption } from '../../ui'
import type { useStoryboardLiveOptions } from '../StoryNodeMutationEditor'

export type StoryboardLiveOptions = ReturnType<typeof useStoryboardLiveOptions>

export interface NodeInspectorProps {
  worldId: string
  board: Storyboard
  node: StoryNode
  boardTitle: string
  allBoardOptions: { value: string; label: string; group: string }[]
  targetSubBoard: Storyboard | null
  opts: StoryboardLiveOptions
  onPatchData: (patch: Partial<StoryNodeData>) => void
  /** Currently focused dialogue line / narration beat index synced with Live Stage Preview. */
  focusIndex?: number
  onFocusIndex?: (idx: number) => void
  /** Trigger a live impact FX replay on the Studio's stage preview. */
  onPreviewImpact?: (effect: VisualEffectInstance) => void
}

export const INP =
  'h-7 w-full border border-line/55 tone-well-70 px-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none'
export const TXT =
  'w-full resize-y border border-line/55 tone-well-70 p-1.5 text-[11.5px] leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none'

export const CURTAIN_OPTIONS: BrowseOption[] = [
  { value: 'fade_black', label: 'Fade to Black', group: 'Curtain' },
  { value: 'fade_in', label: 'Fade In', group: 'Curtain' },
  { value: 'hold', label: 'Hold Black Card', group: 'Curtain' }
]

export const COMPARE_OP_OPTIONS: BrowseOption[] = [
  { value: 'is_set', label: 'Is Set (Truthy)', group: 'Compare' },
  { value: 'is_unset', label: 'Is Unset (Falsy)', group: 'Compare' },
  { value: 'eq', label: 'Equals (==)', group: 'Compare' },
  { value: 'neq', label: 'Not Equals (!=)', group: 'Compare' },
  { value: 'gt', label: 'Greater (>)', group: 'Compare' },
  { value: 'gte', label: 'At Least (>=)', group: 'Compare' },
  { value: 'lt', label: 'Less (<)', group: 'Compare' },
  { value: 'lte', label: 'At Most (<=)', group: 'Compare' },
  { value: 'contains', label: 'Contains', group: 'Compare' }
]

export const NUM_OP_OPTIONS = COMPARE_OP_OPTIONS.filter((o) => ['eq', 'neq', 'gt', 'gte', 'lt', 'lte'].includes(o.value))

export const LOGIC_OP_OPTIONS: BrowseOption[] = [
  { value: 'and', label: 'ALL pass (AND)', group: 'Logic' },
  { value: 'or', label: 'ANY passes (OR)', group: 'Logic' },
  { value: 'not', label: 'NONE pass (NOT)', group: 'Logic' }
]

export const VAR_OP_OPTIONS: BrowseOption[] = [
  { value: 'set', label: 'Set (=)', group: 'Operation' },
  { value: 'add', label: 'Add (+)', group: 'Operation' },
  { value: 'sub', label: 'Subtract (−)', group: 'Operation' },
  { value: 'toggle', label: 'Toggle Bool', group: 'Operation' },
  { value: 'clear', label: 'Clear / Delete', group: 'Operation' }
]

export const INPUT_MODE_OPTIONS: BrowseOption[] = [
  { value: 'choices', label: 'Choice Pills', group: 'Input' },
  { value: 'text', label: 'Free Text', group: 'Input' },
  { value: 'slider', label: 'Number Slider', group: 'Input' }
]

export const DAY_PHASE_OPTIONS: BrowseOption[] = [
  { value: '', label: 'Any Time', group: 'Phase' },
  { value: 'dawn', label: 'Dawn', group: 'Phase' },
  { value: 'day', label: 'Day', group: 'Phase' },
  { value: 'dusk', label: 'Dusk', group: 'Phase' },
  { value: 'night', label: 'Night', group: 'Phase' }
]

export const ACTOR_STATUS_OPTIONS: BrowseOption[] = [
  { value: 'alive', label: 'Alive', group: 'Status' },
  { value: 'dead', label: 'Dead / Fallen', group: 'Status' },
  { value: 'in_party', label: 'In Party', group: 'Status' },
  { value: 'present', label: 'Present Here', group: 'Status' }
]

export const REST_OPTIONS: BrowseOption[] = [
  { value: 'none', label: 'Advance Clock', group: 'Rest' },
  { value: 'short', label: 'Short Rest', group: 'Rest' },
  { value: 'long', label: 'Long Rest', group: 'Rest' }
]

export const STANCE_FILTER_OPTIONS: BrowseOption[] = [
  { value: '', label: 'Any Stance', group: 'Stance' },
  { value: 'allied', label: 'Allied', group: 'Stance' },
  { value: 'friendly', label: 'Friendly', group: 'Stance' },
  { value: 'neutral', label: 'Neutral', group: 'Stance' },
  { value: 'unfriendly', label: 'Unfriendly', group: 'Stance' },
  { value: 'hostile', label: 'Hostile', group: 'Stance' }
]

export const MOOD_OPTIONS: BrowseOption[] = ZONE_MOOD_PRESETS.map((m) => ({ value: m, label: m, group: 'Mood' }))
export const WEATHER_OPTIONS: BrowseOption[] = BUILTIN_WEATHER_DEFS.map((w) => ({ value: w.id, label: w.label, group: 'Weather' }))

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex items-center justify-between gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">{label}</span>
        {hint && <span className="text-[9.5px] text-faint">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

export function ArtField({
  node,
  boardTitle,
  fieldKey,
  label,
  onPatchData
}: {
  node: StoryNode
  boardTitle: string
  fieldKey: 'image' | 'speakerImage' | 'frameImage' | 'overlayImage'
  label: string
  onPatchData: (patch: Partial<StoryNodeData>) => void
}) {
  const val = node.data[fieldKey]
  const pick = (e: React.MouseEvent) =>
    openArtMenu(e, {
      title: `${label} — ${node.title}`,
      prompt: node.data.text || node.data.caption || `${boardTitle} — ${node.title}`,
      currentImage: val || null,
      onPicked: (assetId) => onPatchData({ [fieldKey]: assetId || undefined })
    })

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        title={val ? `Change ${label}` : `Pick or generate ${label}`}
        onClick={pick}
        className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/60 tone-well-60 hover:border-accent cursor-pointer"
      >
        {val ? <AssetMedia id={val} className="h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4 text-faint" />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">{label}</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={pick} className="text-[11px] font-semibold text-accent hover:underline cursor-pointer">
            {val ? 'Change art' : 'Pick / Generate art'}
          </button>
          {val && (
            <button
              type="button"
              onClick={() => onPatchData({ [fieldKey]: undefined })}
              className="text-[10.5px] text-dim hover:text-alert cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const COMPARE_PILLS: readonly { value: StoryCompareOp; label: string; tip: string }[] = [
  { value: 'is_set', label: 'Set', tip: 'Is Set (Truthy)' },
  { value: 'is_unset', label: 'Unset', tip: 'Is Unset (Falsy)' },
  { value: 'eq', label: '=', tip: 'Equals' },
  { value: 'neq', label: '≠', tip: 'Not Equals' },
  { value: 'gt', label: '>', tip: 'Greater Than' },
  { value: 'gte', label: '≥', tip: 'At Least' },
  { value: 'lt', label: '<', tip: 'Less Than' },
  { value: 'lte', label: '≤', tip: 'At Most' },
  { value: 'contains', label: 'Has', tip: 'Contains' }
]

const NUM_PILLS = COMPARE_PILLS.filter((p) => p.value !== 'is_set' && p.value !== 'is_unset' && p.value !== 'contains')

/** Instant 1-click operator strip — replaces multi-click dropdowns for compare operators. */
export function CompareOpBar({
  value,
  numericOnly = false,
  onChange
}: {
  value: StoryCompareOp
  numericOnly?: boolean
  onChange: (next: StoryCompareOp) => void
}) {
  const list = numericOnly ? NUM_PILLS : COMPARE_PILLS
  return (
    <div className="inline-flex flex-wrap border border-line/50 tone-well-60">
      {list.map((op) => (
        <button
          key={op.value}
          type="button"
          title={op.tip}
          onClick={() => onChange(op.value)}
          className={cn(
            'h-6 px-1.5 font-data text-[10.5px] font-semibold transition-colors cursor-pointer',
            value === op.value
              ? 'bg-accent text-on-accent'
              : 'text-dim hover:tone-panel-80 hover:text-ink'
          )}
        >
          {op.label}
        </button>
      ))}
    </div>
  )
}