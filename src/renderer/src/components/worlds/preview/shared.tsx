import type { MouseEvent, ReactNode } from 'react'
import { ImagePlus } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components/zone/ZoneAtmosphere'
import type { StoryNode } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { zoneMoodLight } from '../../play/hud/RegionBanner'
import { MoodGlow } from '../../shell/MoodGlow'

export interface NodePreviewProps {
  node: StoryNode
  isInspector: boolean
  artButton: ReactNode
}

export function PreviewMoodWash({ preset, strength = 0.35 }: { preset?: ZoneMoodPreset; strength?: number }) {
  const light = zoneMoodLight(preset, strength)
  if (!light) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <MoodGlow light={light} />
    </div>
  )
}

export function PreviewArtButton({
  hasImage,
  isInspector,
  onPickArt
}: {
  hasImage: boolean
  isInspector: boolean
  onPickArt: (e: MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      data-canvas-ui
      title={hasImage ? 'Change backdrop art' : 'Set backdrop art'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onPickArt(e)
      }}
      className={cn(
        'absolute right-1.5 top-1.5 z-20 flex h-6 items-center gap-1 border border-line/70 tone-panel-90 px-1.5 font-ui text-[9.5px] font-semibold text-ink transition-opacity hover:border-accent hover:text-accent cursor-pointer',
        isInspector ? 'opacity-90 hover:opacity-100' : 'opacity-0 group-hover/vis:opacity-100'
      )}
    >
      <ImagePlus className="h-3 w-3 text-accent" />
      {isInspector && <span>{hasImage ? 'Art' : 'Add Art'}</span>}
    </button>
  )
}
