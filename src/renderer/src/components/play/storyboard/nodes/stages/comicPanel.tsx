import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  interpolateStoryVars,
  type ComicBubbleStyle,
  type ComicLayoutKind,
  type StoryComicPanel
} from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { playSfx } from '../../../../../store/audio'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import { useStagePropHandler } from '../../StagePropsLayer'
import type { StageProps } from '../../types'

const GRID_CLASS = new Map<ComicLayoutKind, string>([
  ['split_2', 'grid-cols-1 sm:grid-cols-2 grid-rows-1'],
  ['strip_3', 'grid-cols-1 sm:grid-cols-3 grid-rows-1'],
  ['manga_4', 'grid-cols-2 grid-rows-2'],
  ['splash_3', 'grid-cols-2 grid-rows-2'],
  ['tall_2', 'grid-cols-1 grid-rows-2']
])

function panelSpanClass(layout: ComicLayoutKind, idx: number): string {
  if (layout === 'splash_3' && idx === 0) return 'row-span-2'
  return ''
}

function ComicSpeechBubble({
  speaker,
  text,
  style
}: {
  speaker?: string
  text: string
  style: ComicBubbleStyle
}) {
  if (style === 'none' || !text.trim()) return null

  if (style === 'narration') {
    return (
      <div className="absolute inset-x-3 top-3 z-10 border-2 border-accent/85 tone-panel-95 px-3 py-1.5 shadow-lg">
        {speaker && (
          <span className="mr-1.5 font-label text-[9.5px] font-bold caps-8 text-accent">{speaker}:</span>
        )}
        <span className="font-serif text-[13px] italic leading-snug text-ink">{text}</span>
      </div>
    )
  }

  if (style === 'shout') {
    return (
      <div className="absolute bottom-3 left-3 right-3 z-10 flex justify-center">
        <div
          className="relative max-w-[92%] border-2 border-accent bg-bg/95 px-4 py-2 text-center shadow-2xl -rotate-1"
          style={{
            clipPath:
              'polygon(3% 10%, 14% 0%, 28% 8%, 45% 0%, 62% 8%, 78% 0%, 92% 9%, 100% 24%, 95% 48%, 100% 74%, 90% 94%, 72% 88%, 54% 100%, 36% 89%, 18% 100%, 6% 88%, 0% 62%, 5% 36%)'
          }}
        >
          {speaker && (
            <span className="block font-label text-[9px] font-bold caps-10 text-accent">{speaker}</span>
          )}
          <span className="block font-display text-[15px] font-extrabold uppercase tracking-tight text-ink">
            {text}
          </span>
        </div>
      </div>
    )
  }

  if (style === 'thought') {
    return (
      <div className="absolute bottom-3 left-3 right-3 z-10 flex justify-start">
        <div className="max-w-[90%] rounded-2xl border border-dashed border-line/80 tone-panel-95 px-3.5 py-2 shadow-xl">
          {speaker && (
            <span className="block font-label text-[9px] font-bold caps-8 text-dim">{speaker}</span>
          )}
          <span className="block font-serif text-[13px] italic leading-snug text-ink/90">{text}</span>
        </div>
      </div>
    )
  }

  // Standard crisp Comic Speech Bubble
  return (
    <div className="absolute bottom-3 left-3 right-3 z-10 flex justify-start">
      <div className="max-w-[92%] rounded-xl border-2 border-line/85 tone-panel-95 px-3.5 py-2 shadow-xl">
        {speaker && (
          <span className="block font-display text-[10.5px] font-bold text-accent">{speaker}</span>
        )}
        <span className="block font-ui text-[13px] font-medium leading-snug text-ink">{text}</span>
      </div>
    </div>
  )
}

/**
 * Multi-Panel Comic / Manga Page Stage.
 * Renders illustrated graphic-novel panel grids with crisp gutters, speech/shout/thought/narration
 * bubbles, angled kinetic SFX onomatopoeia stamps, and sequential panel-by-panel pop-in reveal.
 */
function ComicPanelStage(stageProps: StageProps) {
  const { node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather } = stageProps
  const onInteractProp = useStagePropHandler(stageProps)
  const d = node.data
  const layout: ComicLayoutKind = d.comicLayout ?? 'strip_3'
  const sequential = (d.revealMode ?? 'sequential') === 'sequential'
  const panels: StoryComicPanel[] = useMemo(() => {
    const raw = d.comicPanels ?? []
    return raw.length ? raw : [{ id: 'p1', bubbleStyle: 'narration', text: '' }]
  }, [d.comicPanels])

  const [revealedCount, setRevealedCount] = useState(() => (sequential ? 1 : panels.length))
  const shownCount = sequential ? Math.min(revealedCount, panels.length) : panels.length
  const hasMore = sequential && shownCount < panels.length

  // Trigger per-panel audio SFX as each panel reveals
  useEffect(() => {
    const newest = panels[shownCount - 1]
    if (!newest?.sfx?.length) return
    const cancels = newest.sfx.map((cue) => playSfx(cue.trackId, { volume: cue.volume, delayMs: cue.delayMs }))
    return () => {
      for (const c of cancels) c()
    }
  }, [node.id, panels, shownCount])

  const advance = useCallback(() => {
    if (hasMore) {
      setRevealedCount((c) => Math.min(panels.length, c + 1))
      return
    }
    const beats = panels
      .map((p) => {
        const txt = interpolateStoryVars(p.text ?? '', mergedFlags).trim()
        const spk = interpolateStoryVars(p.speaker ?? '', mergedFlags).trim()
        const stamp = interpolateStoryVars(p.sfxStamp ?? '', mergedFlags).trim()
        return [stamp ? `*${stamp}*` : '', spk && txt ? `**${spk}:** "${txt}"` : txt].filter(Boolean).join(' ')
      })
      .filter(Boolean)
    if (beats.length) vm.recordBeat(beats.join(' / '))
    vm.advanceFromStage(node, 'next')
  }, [hasMore, panels, mergedFlags, vm, node])

  useAutoAdvance(d.autoAdvanceMs, advance)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        advance()
      } else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && sequential && shownCount > 1) {
        e.preventDefault()
        setRevealedCount((c) => Math.max(1, c - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance, sequential, shownCount])

  const pageHeader = interpolateStoryVars(d.caption ?? '', mergedFlags).trim()
  const gridClass = GRID_CLASS.get(layout) ?? GRID_CLASS.get('strip_3')!

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      flags={mergedFlags}
      onInteractProp={onInteractProp}
      darken="deep"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col justify-between gap-3 overflow-hidden bg-bg p-5 sm:p-7 select-none"
    >
      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <span className="font-display text-[15px] font-bold tracking-wide text-accent">
          {pageHeader || interpolateStoryVars(node.title, mergedFlags)}
        </span>
        <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
          {sequential && panels.length > 1 && (
            <span className="font-data text-[10.5px] font-semibold text-dim">
              Panel {shownCount} / {panels.length}
            </span>
          )}
          <button
            type="button"
            onClick={vm.handleExit}
            className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Comic / Manga Multi-Panel Page Frame */}
      <div className={cn('relative z-10 mx-auto grid min-h-0 w-full max-w-5xl flex-1 gap-3', gridClass)}>
        {panels.map((panel, pi) => {
          const visible = pi < shownCount
          const isNewest = pi === shownCount - 1
          const text = interpolateStoryVars(panel.text ?? '', mergedFlags)
          const speaker = interpolateStoryVars(panel.speaker ?? '', mergedFlags).trim()
          const sfxStamp = interpolateStoryVars(panel.sfxStamp ?? '', mergedFlags).trim()
          const span = panelSpanClass(layout, pi)

          return (
            <div
              key={panel.id}
              className={cn(
                'relative overflow-hidden border-2 bg-bg shadow-2xl transition-all duration-300',
                span,
                visible
                  ? isNewest
                    ? 'scale-100 border-accent/85 opacity-100'
                    : 'scale-100 border-line/80 opacity-95'
                  : 'pointer-events-none scale-95 border-line/20 opacity-0'
              )}
            >
              {panel.image ? (
                <AssetMedia id={panel.image} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-panel/80 via-well/70 to-bg">
                  <span className="font-display text-[28px] font-bold text-faint/30">#{pi + 1}</span>
                </div>
              )}

              {/* Subtle comic ink vignette */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/70 via-transparent to-bg/25" />

              {/* Kinetic Angled Manga/Comic SFX Onomatopoeia Stamp */}
              {sfxStamp && (
                <div className="pointer-events-none absolute right-3 top-3 z-20 -rotate-6 select-none">
                  <span className="inline-block border-2 border-accent bg-accent px-2.5 py-0.5 font-display text-[18px] font-black uppercase tracking-wider text-on-accent shadow-xl sm:text-[22px]">
                    {sfxStamp}
                  </span>
                </div>
              )}

              <ComicSpeechBubble
                speaker={speaker || undefined}
                text={text}
                style={panel.bubbleStyle ?? 'speech'}
              />
            </div>
          )
        })}
      </div>

      {/* Footer Advance Cue */}
      <div className="relative z-10 flex items-center justify-end">
        <span className="inline-flex items-center gap-1 font-display text-[12.5px] font-bold text-accent">
          <span>{hasMore ? 'Next Panel' : 'Turn Page'}</span>
          <ChevronRight className="h-4 w-4 animate-pulse" />
        </span>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'comic_panel', Stage: ComicPanelStage })
