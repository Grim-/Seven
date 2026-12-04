import { useEffect, useState } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

function CurtainStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [ready, setReady] = useState(false)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  useEffect(() => {
    const ms = Math.max(350, node.data.durationMs ?? 900)
    const timer = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(timer)
  }, [node.data.durationMs])

  const advance = () => {
    if (caption) vm.recordBeat(caption)
    vm.advanceFromStage(node, 'next')
  }
  useAutoAdvance(ready ? node.data.autoAdvanceMs : 0, advance)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      darken="deep"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-canvas px-8 text-center select-none"
    >
      <div className="relative z-10 flex max-w-xl flex-col items-center gap-4">
        {caption && <p className="font-serif text-[20px] italic leading-relaxed text-ink/90">{caption}</p>}
        <span
          className={cn(
            'font-ui text-[11px] font-semibold tracking-widest text-dim transition-opacity duration-500',
            ready ? 'opacity-90' : 'opacity-25'
          )}
        >
          Click to continue
        </span>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'curtain', Stage: CurtainStage })
