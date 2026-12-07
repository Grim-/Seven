import type { MouseEvent, ReactNode } from 'react'
import { ImagePlus, X } from 'lucide-react'
import type { StoryNode } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'

export interface NodePreviewProps {
  node: StoryNode
  isInspector: boolean
  /** Currently focused dialogue line or narration beat index inside the Studio editor. */
  focusIndex?: number
  /** Incremented whenever the author clicks Test Impact FX in the Studio. */
  impactReplayTick?: number
  artButton: ReactNode
}

export function PreviewArtButton({
  hasImage,
  isInspector,
  onPickArt,
  onClearArt
}: {
  hasImage: boolean
  isInspector: boolean
  onPickArt: (e: MouseEvent<HTMLButtonElement>) => void
  onClearArt?: () => void
}) {
  return (
    <div
      data-canvas-ui
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        'absolute right-1.5 top-1.5 z-20 flex items-center gap-1 transition-opacity',
        isInspector ? 'opacity-95 hover:opacity-100' : 'opacity-0 group-hover/vis:opacity-100'
      )}
    >
      <button
        type="button"
        title={hasImage ? 'Change backdrop art' : 'Set backdrop art'}
        onClick={(e) => {
          e.stopPropagation()
          onPickArt(e)
        }}
        className="flex h-6 items-center gap-1 border border-line/70 tone-panel-90 px-1.5 font-ui text-[9.5px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
      >
        <ImagePlus className="h-3 w-3 text-accent" />
        {isInspector && <span>{hasImage ? 'Art' : 'Add Art'}</span>}
      </button>
      {hasImage && isInspector && onClearArt && (
        <button
          type="button"
          title="Clear backdrop art"
          onClick={(e) => {
            e.stopPropagation()
            onClearArt()
          }}
          className="flex h-6 w-6 items-center justify-center border border-line/70 tone-panel-90 text-dim hover:border-alert hover:text-alert cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
