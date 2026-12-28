import type { WorkItem } from '@shared/work'
import { StageBackdrop, type StageDayPhase } from '../stageVisuals'
import { StageWorkNote } from './StageWorkNote'

/**
 * Covers the stage while its place can't be shown at all yet (`stageVeiled`): the place's painted backdrop, a storybook
 * line, and the note of the work it waits on. The HUD stays above it and usable.
 */
export function StageVeil({ work, backdropImage, dayPhase }: { work: readonly WorkItem[]; backdropImage?: string | null; dayPhase?: StageDayPhase }) {
  return (
    <div className="stage-fade-in absolute inset-0 z-10">
      <StageBackdrop backdropImage={backdropImage} dayPhase={dayPhase} darken="deep" blurBackdrop />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6">
        <span className="stage-title-shadow font-display text-[22px] italic text-ink phone:text-[18px]">The world takes shape…</span>
        <StageWorkNote items={work} />
      </div>
    </div>
  )
}
