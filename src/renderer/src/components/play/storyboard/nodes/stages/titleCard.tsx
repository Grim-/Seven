import { interpolateStoryVars } from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

function TitleCardStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const title = interpolateStoryVars(node.title, mergedFlags)
  const subtitle = interpolateStoryVars(node.data.subtitle ?? '', mergedFlags)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      darken="deep"
      onClick={() => {
        vm.recordBeat(`## ${title}${subtitle ? ` — ${subtitle}` : ''}`)
        vm.advanceFromStage(node, 'next')
      }}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-bg px-8 text-center select-none"
    >
      <div className="relative z-10 flex max-w-2xl flex-col items-center gap-4">
        {subtitle && <span className="font-label text-[11px] font-bold caps-12 text-accent">{subtitle}</span>}
        <h1 className="font-display text-[36px] font-bold tracking-wide text-ink drop-shadow-sm">{title}</h1>
        <div className="h-[1px] w-32 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
        <span className="pt-4 font-ui text-[11px] font-semibold tracking-widest text-dim/85">Click to continue</span>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'title_card', Stage: TitleCardStage })
