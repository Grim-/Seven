import { useEffect, useState } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { engine } from '../../../../../lib/ipc'
import { registerStoryNode } from '../../registry'
import type { StageProps } from '../../types'

function CurtainStage({ node, engine: vm, mergedFlags }: StageProps) {
  const [ready, setReady] = useState(false)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  useEffect(() => {
    const ms = Math.max(350, node.data.durationMs ?? 900)
    const timer = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(timer)
  }, [node.data.durationMs])

  return (
    <div
      onClick={() => {
        if (caption) vm.recordBeat(caption)
        vm.advanceFromStage(node, 'next')
      }}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center bg-canvas px-8 text-center transition-opacity duration-700 select-none"
    >
      <div className="flex max-w-xl flex-col items-center gap-4">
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
    </div>
  )
}
registerStoryNode({ kind: 'curtain', Stage: CurtainStage })
