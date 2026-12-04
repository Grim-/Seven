import { useEffect } from 'react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { MoodGlow } from '../../../../shell/MoodGlow'
import { zoneMoodLight } from '../../../hud/RegionBanner'
import { registerStoryNode } from '../../registry'
import type { StageProps } from '../../types'

function DelayStage({ node, engine: vm, mergedFlags, activeMoodScope }: StageProps) {
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)
  const scopedMood = zoneMoodLight(
    node.data.moodPreset ?? activeMoodScope?.preset,
    node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35
  )

  useEffect(() => {
    const ms = Math.max(150, node.data.durationMs ?? 900)
    const timer = setTimeout(() => vm.advanceFromStage(node, 'next'), ms)
    return () => clearTimeout(timer)
  }, [node, vm])

  return (
    <div
      onClick={() => vm.advanceFromStage(node, 'next')}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center bg-bg/92 px-8 text-center select-none"
    >
      {scopedMood && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <MoodGlow light={scopedMood} />
        </div>
      )}
      <div className="relative z-10 flex max-w-lg flex-col items-center gap-3">
        {caption && <p className="font-serif text-[18px] italic text-ink/85">{caption}</p>}
        <span className="font-label text-[10px] font-semibold caps-8 text-dim/70">Hold… (click to continue)</span>
      </div>
    </div>
  )
}
registerStoryNode({ kind: 'delay', Stage: DelayStage })
