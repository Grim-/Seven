import { useCallback, useEffect } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { activeStageLayoutId, stageLayout } from '../../layouts'
import '../../layouts/all'
import type { TitleCardProps } from '../../layouts/titleCardParts'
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
  const Layout = stageLayout<TitleCardProps>('title_card', activeStageLayoutId('title_card', node.data))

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
      {Layout && <Layout title={title} subtitle={subtitle} caption={caption} />}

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
