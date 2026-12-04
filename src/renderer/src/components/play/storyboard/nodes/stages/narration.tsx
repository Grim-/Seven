import { useState } from 'react'
import { interpolateStoryVars, resolveNarrationBeats } from '@shared/game/storyboards'
import { Markdown } from '../../../../chat/Markdown'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance, useTypewriter } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

function NarrationStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [subStepIdx, setSubStepIdx] = useState(0)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const beats = resolveNarrationBeats(node.data)
  const idx = Math.min(subStepIdx, Math.max(0, beats.length - 1))
  const beat = beats[idx]
  const text = interpolateStoryVars(beat?.text ?? '', mergedFlags)
  const hasMore = idx < beats.length - 1
  const typed = useTypewriter(text, node.data.typewriter === true, node.data.typeSpeedMs)

  const advance = () => {
    if (!typed.done) {
      typed.finish()
      return
    }
    vm.recordBeat(`**${title}:** ${text}`)
    if (hasMore) setSubStepIdx(idx + 1)
    else vm.advanceFromStage(node, 'next')
  }
  useAutoAdvance(typed.done ? node.data.autoAdvanceMs : 0, advance)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      backdropImage={beat?.image ?? node.data.image ?? null}
      darken="medium"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-bg pb-16 pt-12 px-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col gap-3 border-t-2 border-t-accent px-7 py-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-[20px] font-bold text-ink">{title}</h2>
            {beats.length > 1 && (
              <span className="font-data text-[10.5px] font-semibold text-dim">
                {idx + 1} / {beats.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              vm.handleExit()
            }}
            className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
          >
            Exit
          </button>
        </div>
        <Markdown text={typed.shown} className="font-serif text-[15.5px] leading-relaxed text-ink/92" />
        <div className="flex items-center justify-between pt-1">
          {idx > 0 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setSubStepIdx(idx - 1)
              }}
              className="font-ui text-[11.5px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              ← Back
            </button>
          ) : (
            <span />
          )}
          <span className="font-display text-[12px] font-bold text-accent">
            {!typed.done ? 'Skip →' : hasMore ? 'Next Beat →' : 'Continue →'}
          </span>
        </div>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'narration', Stage: NarrationStage })
