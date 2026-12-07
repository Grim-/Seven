import { useState, type MouseEvent } from 'react'
import { ChevronLeft, ChevronRight, Clapperboard, ImagePlus, X, Zap } from 'lucide-react'
import {
  resolveSceneLines,
  STORY_NODE_BY_KIND,
  type StoryNode
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { isVisualDisplayNode, StoryNodeVisualPreview } from '../StoryNodeVisualPreview'

/**
 * Dedicated Live Scene Preview card attached directly to a Storyboard graph node.
 * Shows the actual 16:9 stage composition (camera, scene-space standees, Beat-persistent FX)
 * with live beat/line stepping, impact replay, backdrop art swap, and 1-click Scene Director launch.
 */
export function NodeScenePreview({
  node,
  onClose,
  onPickArt,
  onClearArt,
  onOpenDirector
}: {
  node: StoryNode
  onClose: () => void
  onPickArt?: (e: MouseEvent<HTMLButtonElement>) => void
  onClearArt?: () => void
  onOpenDirector?: () => void
}) {
  const [focusIndex, setFocusIndex] = useState(0)
  const [impactTick, setImpactTick] = useState(0)

  if (!isVisualDisplayNode(node.kind)) return null

  const meta = STORY_NODE_BY_KIND[node.kind]
  const stepCount =
    node.kind === 'scene_line'
      ? resolveSceneLines(node.data, node.title).length
      : node.kind === 'comic_panel'
        ? Math.max(1, node.data.comicPanels?.length ?? 0)
        : 1
  const safeFocus = Math.min(Math.max(0, focusIndex), Math.max(0, stepCount - 1))

  return (
    <div
      data-canvas-ui
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto relative flex w-[380px] flex-col border border-accent/65 tone-panel-95 shadow-2xl"
    >
      {/* Visual tether connector pointing back to the parent graph node */}
      <span
        aria-hidden
        className="pointer-events-none absolute -left-3 top-4 h-[2px] w-3 bg-accent/80"
      />

      {/* Compact Preview Header */}
      <div className="flex items-center justify-between gap-2 border-b border-line/45 tone-well-80 px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-label text-[9px] font-bold caps-8 text-accent">{meta.badge}</span>
          <span className="truncate font-display text-[11.5px] font-bold text-ink">{node.title}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {stepCount > 1 && (
            <div className="inline-flex items-center border border-line/50 tone-panel-80">
              <button
                type="button"
                disabled={safeFocus === 0}
                title="Previous line / beat"
                onClick={() => setFocusIndex(Math.max(0, safeFocus - 1))}
                className="flex h-5 w-5 items-center justify-center text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <span className="px-1 font-data text-[9.5px] font-bold text-ink">
                {safeFocus + 1}/{stepCount}
              </span>
              <button
                type="button"
                disabled={safeFocus >= stepCount - 1}
                title="Next line / beat"
                onClick={() => setFocusIndex(Math.min(stepCount - 1, safeFocus + 1))}
                className="flex h-5 w-5 items-center justify-center text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            title="Replay impact FX"
            onClick={() => setImpactTick((t) => t + 1)}
            className="flex h-5 w-5 items-center justify-center border border-line/50 tone-panel-80 text-accent hover:border-accent cursor-pointer"
          >
            <Zap className="h-3 w-3" />
          </button>

          {onPickArt && (
            <button
              type="button"
              title="Change scene backdrop art"
              onClick={onPickArt}
              className="flex h-5 w-5 items-center justify-center border border-line/50 tone-panel-80 text-dim hover:border-accent hover:text-accent cursor-pointer"
            >
              <ImagePlus className="h-3 w-3" />
            </button>
          )}

          {node.kind === 'scene_line' && onOpenDirector && (
            <button
              type="button"
              title="Open full-screen Scene Director"
              onClick={onOpenDirector}
              className="inline-flex h-5 items-center gap-1 border border-accent/60 bg-accent/15 px-1.5 font-ui text-[9.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              <Clapperboard className="h-2.5 w-2.5" />
              <span>Direct</span>
            </button>
          )}

          <button
            type="button"
            title="Close attached preview"
            onClick={onClose}
            className={cn(
              'flex h-5 w-5 items-center justify-center text-dim hover:text-alert cursor-pointer'
            )}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live 16:9 Stage Viewport */}
      <div className="relative aspect-video w-full overflow-hidden bg-bg">
        <StoryNodeVisualPreview
          node={node}
          variant="inspector"
          focusIndex={safeFocus}
          impactReplayTick={impactTick}
          onPickArt={onPickArt}
          onClearArt={onClearArt}
        />
      </div>
    </div>
  )
}
