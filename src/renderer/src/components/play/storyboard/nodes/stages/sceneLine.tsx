import { useState } from 'react'
import { showName } from '@shared/ids'
import { interpolateStoryVars, resolveSceneLines } from '@shared/game/storyboards'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../../lib/cn'
import { Markdown } from '../../../../chat/Markdown'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { CharacterStandee } from '../../../stageVisuals'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance, useTypewriter } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

const STANDEE_POSITIONS = new Map<string, string>([
  ['right', 'right-8 bottom-10 w-[40%] max-w-[460px]'],
  ['center', 'left-1/2 -translate-x-1/2 bottom-10 w-[44%] max-w-[500px]'],
  ['left', 'left-8 bottom-10 w-[40%] max-w-[460px]']
])

function SceneLineStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [subStepIdx, setSubStepIdx] = useState(0)
  const lines = resolveSceneLines(node.data, node.title)
  const idx = Math.min(subStepIdx, Math.max(0, lines.length - 1))
  const activeLine = lines[idx]
  const sheetPreview = useEntryPreview(activeLine?.speakerSheet ? actorLink(activeLine.speakerSheet) : '')
  const sheetEntry = sheetPreview && !('missing' in sheetPreview) ? sheetPreview : null
  const portrait = activeLine?.speakerImage || sheetEntry?.image || null
  const speaker = interpolateStoryVars(
    activeLine?.speakerName || (sheetEntry ? showName(sheetEntry.title) : node.title),
    mergedFlags
  )
  const lineText = interpolateStoryVars(activeLine?.text ?? '', mergedFlags)
  const side = activeLine?.standeeSide ?? 'left'
  const hasMore = idx < lines.length - 1
  const standeePos = STANDEE_POSITIONS.get(side) ?? STANDEE_POSITIONS.get('left')!

  const typed = useTypewriter(lineText, node.data.typewriter === true, node.data.typeSpeedMs)

  const advance = () => {
    if (!typed.done) {
      typed.finish()
      return
    }
    if (lineText.trim()) vm.recordBeat(`**${speaker}:** "${lineText}"`)
    if (hasMore) setSubStepIdx(idx + 1)
    else vm.advanceFromStage(node, 'next')
  }
  useAutoAdvance(typed.done ? node.data.autoAdvanceMs : 0, advance)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      ambientImage={portrait}
      backdropImage={activeLine?.image ?? null}
      darken="medium"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-bg pb-10 pt-10 px-6 select-none"
    >
      <div className={cn('pointer-events-none absolute top-6 z-[2] transition-all duration-300', standeePos)}>
        <CharacterStandee image={portrait} name={speaker} align={side === 'center' ? 'center' : 'left'} />
      </div>
      <div className="shell-slate relative z-10 flex w-full max-w-3xl flex-col gap-2.5 border-t-2 border-t-accent px-7 py-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-[17px] font-bold text-accent">{speaker}</span>
            {lines.length > 1 && (
              <span className="font-data text-[10.5px] font-semibold text-dim">
                {idx + 1} / {lines.length}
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
        <Markdown text={typed.shown} className="font-serif text-[16px] leading-relaxed text-ink/95" />
        <div className="flex items-center justify-between">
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
            {!typed.done ? 'Skip →' : hasMore ? 'Next Line →' : 'Continue →'}
          </span>
        </div>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'scene_line', Stage: SceneLineStage })
