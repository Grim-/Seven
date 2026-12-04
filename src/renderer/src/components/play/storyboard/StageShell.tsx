import type { ReactNode } from 'react'
import type { StoryNode } from '@shared/game/storyboards'
import { MoodGlow } from '../../shell/MoodGlow'
import { zoneMoodLight } from '../hud/RegionBanner'
import { StageBackdrop, type StageDayPhase } from '../stageVisuals'
import type { MoodScopeState } from './types'

export function StageShell({
                             node,
                             dayPhase,
                             activeMoodScope,
                             ambientImage = null,
                             backdropImage = null,
                             darken = 'deep',
                             className,
                             onClick,
                             children
                           }: {
  node: StoryNode
  dayPhase: StageDayPhase
  activeMoodScope: MoodScopeState | null
  ambientImage?: string | null
  backdropImage?: string | null
  darken?: 'medium' | 'deep'
  className: string
  onClick?: () => void
  children: ReactNode
}) {
  const scopedMood = zoneMoodLight(
    node.data.moodPreset ?? activeMoodScope?.preset,
    node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35
  )
  return (
    <div onClick={onClick} className={className}>
      <StageBackdrop
        backdropImage={backdropImage ?? node.data.image ?? null}
        ambientImage={ambientImage}
        dayPhase={dayPhase}
        darken={darken}
      />
      {scopedMood && (
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
          <MoodGlow light={scopedMood} />
        </div>
      )}
      {children}
    </div>
  )
}
