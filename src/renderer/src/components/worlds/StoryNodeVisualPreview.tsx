import { useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { resolveSceneLines, resolveStageStateAtLine, type StoryNode } from '@shared/game/storyboards'
import { stageFx } from '../play/storyboard/fx/registry'
import '../play/storyboard/fx/all'
import { StagePropsLayer } from '../play/storyboard/StagePropsLayer'
import { getNodePreview, hasNodePreview } from './preview/registry'
import { PreviewArtButton } from './preview/shared'

// Auto-discover every self-registering preview module
import.meta.glob('./preview/views/*.tsx', { eager: true })

export interface PreviewTransitionSignal {
  side: 'in' | 'out'
  fxId: string
  ms: number
  tick: number
}

export function isVisualDisplayNode(kind: StoryNode['kind']): boolean {
  return hasNodePreview(kind)
}

/**
 * Live WYSIWYG mini-stage preview showing what a display node will actually render
 * in Play View / Chat Stage — used both directly inside graph node cards and in the
 * Visual Scene Studio left pane (with live beat focus, stacked VisualEffectsLayer,
 * StageCameraRig, and real Web Animations API transition replay!).
 */
export function StoryNodeVisualPreview({
  node,
  variant = 'node',
  focusIndex = 0,
  impactReplayTick = 0,
  transitionSignal = null,
  onPickArt,
  onClearArt
}: {
  node: StoryNode
  variant?: 'node' | 'inspector'
  focusIndex?: number
  impactReplayTick?: number
  transitionSignal?: PreviewTransitionSignal | null
  onPickArt?: (e: MouseEvent<HTMLButtonElement>) => void
  onClearArt?: () => void
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const coverRef = useRef<HTMLDivElement>(null)
  const def = getNodePreview(node.kind)

  useEffect(() => {
    if (!transitionSignal || transitionSignal.tick <= 0) return
    const fx = stageFx(transitionSignal.fxId)
    const content = contentRef.current
    const cover = coverRef.current
    if (!fx) return
    const ms = Math.max(120, transitionSignal.ms || fx.defaultMs || 300)
    const easing = fx.easing ?? 'ease'
    const dir = transitionSignal.side

    if (content) {
      for (const a of content.getAnimations()) a.cancel()
      if (fx.away) {
        const frames = dir === 'out' ? [{}, fx.away, {}] : [fx.away, {}]
        content.animate(frames as Keyframe[], { duration: dir === 'out' ? ms * 1.4 : ms, easing })
      }
    }
    if (cover) {
      for (const a of cover.getAnimations()) a.cancel()
      if (fx.cover) {
        cover.classList.remove('hidden')
        cover.style.background = fx.cover.background
        const frames =
          dir === 'out'
            ? [fx.cover.open, fx.cover.covered, fx.cover.open]
            : [fx.cover.covered, fx.cover.open]
        const anim = cover.animate(frames as Keyframe[], {
          duration: dir === 'out' ? ms * 1.4 : ms,
          easing,
          fill: 'both'
        })
        void anim.finished.then(() => cover.classList.add('hidden')).catch(() => undefined)
      } else {
        cover.classList.add('hidden')
      }
    }
  }, [transitionSignal])

  const previewProps = useMemo(() => {
    if (node.kind === 'scene_line') {
      const lines = resolveSceneLines(node.data, node.title)
      return resolveStageStateAtLine(lines, focusIndex, { props: node.data.props }).props
    }
    return node.data.props ?? []
  }, [node.kind, node.data, node.title, focusIndex])

  if (!def) return null

  const isInspector = variant === 'inspector'
  const artButton =
    def.supportsArt && onPickArt ? (
      <PreviewArtButton
        hasImage={Boolean(node.data.image)}
        isInspector={isInspector}
        onPickArt={onPickArt}
        onClearArt={onClearArt}
      />
    ) : null

  const Preview = def.Component
  return (
    <div className="relative h-full w-full overflow-hidden bg-bg">
      <div ref={contentRef} className="relative h-full w-full">
        <Preview
          node={node}
          isInspector={isInspector}
          focusIndex={focusIndex}
          impactReplayTick={impactReplayTick}
          artButton={artButton}
        />
        {previewProps.length > 0 && (
          <>
            <StagePropsLayer props={previewProps} zBand="behind_cast" triggerKey={`${focusIndex}:${impactReplayTick}`} className="z-[5]" />
            <StagePropsLayer props={previewProps} zBand="over_cast" triggerKey={`${focusIndex}:${impactReplayTick}`} className="z-[15]" />
            <StagePropsLayer props={previewProps} zBand="over_ui" triggerKey={`${focusIndex}:${impactReplayTick}`} className="z-[20]" />
          </>
        )}
      </div>
      <div ref={coverRef} aria-hidden className="pointer-events-none absolute inset-0 z-[70] hidden" />
    </div>
  )
}
