import { useCallback, useEffect } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import { useStagePropHandler } from '../../StagePropsLayer'
import type { StageProps } from '../../types'

function TitleCardStage(stageProps: StageProps) {
  const { node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather } = stageProps
  const onInteractProp = useStagePropHandler(stageProps)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const subtitle = interpolateStoryVars(node.data.subtitle ?? '', mergedFlags)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  const advance = useCallback(() => {
    vm.recordBeat(`## ${title}${subtitle ? ` — ${subtitle}` : ''}`)
    vm.advanceFromStage(node, 'next')
  }, [vm, title, subtitle, node])

  useAutoAdvance(node.data.autoAdvanceMs, advance)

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
      flags={mergedFlags}
      onInteractProp={onInteractProp}
      darken="deep"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-bg px-8 text-center select-none"
    >
      <div className="relative z-10 flex max-w-2xl flex-col items-center gap-4">
        {subtitle && <span className="font-label text-[11px] font-bold caps-12 text-accent">{subtitle}</span>}
        <h1 className="font-display text-[36px] font-bold tracking-wide text-ink drop-shadow-sm">{title}</h1>
        <div className="h-[1px] w-32 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
        {caption && <p className="max-w-lg font-serif text-[15px] italic leading-relaxed text-ink/85">{caption}</p>}
        <span className="pt-4 font-ui text-[11px] font-semibold tracking-widest text-dim/85">Click to continue</span>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          vm.handleExit()
        }}
        className="absolute bottom-5 right-6 z-20 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
      >
        Exit
      </button>
    </StageShell>
  )
}
registerStoryNode({ kind: 'title_card', Stage: TitleCardStage })
