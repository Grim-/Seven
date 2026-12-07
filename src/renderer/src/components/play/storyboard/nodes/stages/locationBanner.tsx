import { useCallback, useEffect } from 'react'
import { ChevronRight, MapPin } from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

/**
 * Cinematic Establishing-Shot Location / Chapter Stamp Stage
 * (Souls Hairline / Persona Corner Ribbon / Storybook Header).
 */
function LocationBannerStage({
  node,
  engine: vm,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const d = node.data
  const style = d.bannerStyle ?? 'souls'
  const mainTitle = interpolateStoryVars(d.subtitle?.trim() || d.placeKey?.trim() || node.title, mergedFlags)
  const stampMeta = interpolateStoryVars(d.stampMeta ?? '', mergedFlags).trim()
  const epigraph = interpolateStoryVars(d.caption ?? '', mergedFlags).trim()

  const advance = useCallback(() => {
    vm.recordBeat(`**Location:** ${mainTitle}${stampMeta ? ` · ${stampMeta}` : ''}`)
    vm.advanceFromStage(node, 'next')
  }, [vm, mainTitle, stampMeta, node])

  useAutoAdvance(d.autoAdvanceMs, advance)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      darken="medium"
      onClick={advance}
      className={cn(
        'relative flex h-full w-full cursor-pointer flex-col overflow-hidden bg-bg p-8 select-none',
        style === 'persona' ? 'items-start justify-end pb-14 pl-10' : 'items-center justify-center text-center'
      )}
    >
      {style === 'souls' && (
        <div className="relative z-10 flex w-full max-w-3xl flex-col items-center gap-3 px-6 py-8">
          {stampMeta && (
            <span className="font-label text-[11px] font-bold caps-14 text-accent/90">{stampMeta}</span>
          )}
          <div className="h-px w-full max-w-md bg-gradient-to-r from-transparent via-accent/75 to-transparent" />
          <h1 className="font-display text-[36px] font-bold tracking-[0.14em] uppercase text-ink sm:text-[48px]">
            {mainTitle}
          </h1>
          <div className="h-px w-full max-w-md bg-gradient-to-r from-transparent via-accent/75 to-transparent" />
          {epigraph && (
            <p className="mt-1 max-w-xl font-serif text-[15px] italic text-dim">{epigraph}</p>
          )}
        </div>
      )}

      {style === 'persona' && (
        <div className="relative z-10 flex max-w-2xl -rotate-1 flex-col gap-2">
          {stampMeta && (
            <span className="inline-flex self-start items-center gap-1.5 bg-accent px-3 py-1 font-label text-[11px] font-bold caps-12 text-on-accent shadow-lg">
              <MapPin className="h-3.5 w-3.5" />
              {stampMeta}
            </span>
          )}
          <div className="border-l-4 border-l-accent tone-panel-95 px-6 py-4 shadow-2xl">
            <h1 className="font-display text-[36px] font-black uppercase leading-none tracking-tight text-ink sm:text-[46px]">
              {mainTitle}
            </h1>
            {epigraph && (
              <p className="mt-2 font-serif text-[14.5px] text-dim">{epigraph}</p>
            )}
          </div>
        </div>
      )}

      {style === 'storybook' && (
        <div className="shell-slate relative z-10 flex max-w-2xl flex-col items-center gap-2.5 border-y-2 border-y-accent/65 px-10 py-7 shadow-2xl">
          {stampMeta && (
            <span className="font-label text-[10.5px] font-bold caps-14 text-accent">{stampMeta}</span>
          )}
          <h1 className="font-display text-[34px] font-bold tracking-wide text-ink sm:text-[42px]">
            {mainTitle}
          </h1>
          {epigraph && (
            <p className="mt-1 font-serif text-[15px] italic leading-relaxed text-dim">{epigraph}</p>
          )}
        </div>
      )}

      <div className="absolute bottom-6 right-7 z-10 flex items-center gap-4">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            vm.handleExit()
          }}
          className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
        >
          Exit
        </button>
        <span className="inline-flex items-center gap-1 font-display text-[12px] font-bold text-accent">
          <span>Continue</span>
          <ChevronRight className="h-4 w-4 animate-pulse" />
        </span>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'location_banner', Stage: LocationBannerStage })
