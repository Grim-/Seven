import { useCallback, useEffect } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

function DelayStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather }: StageProps) {
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  const advance = useCallback(() => {
    vm.advanceFromStage(node, 'next')
  }, [vm, node])

  useEffect(() => {
    const ms = Math.max(150, node.data.durationMs ?? 900)
    const timer = window.setTimeout(advance, ms)
    return () => window.clearTimeout(timer)
  }, [node.data.durationMs, advance])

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
      darken="deep"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-bg px-8 text-center select-none"
    >
      {caption && (
        <div className="relative z-10 max-w-lg">
          <p className="font-serif text-[19px] italic leading-relaxed text-ink/90">{caption}</p>
        </div>
      )}
    </StageShell>
  )
}
registerStoryNode({ kind: 'delay', Stage: DelayStage })
