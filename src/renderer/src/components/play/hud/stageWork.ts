import type { WorkItem } from '@shared/work'
import { PLAY_WORK_AREA } from '@shared/game/playWork'
import { useShownWork } from '../../work/shownWork'

/**
 * The work Play shows over the stage of map `mapId`: what the stage itself does behind the scenes (finding the way…) and
 * work on the map in view (generating, baking, making its cells), while it runs.
 */
export function useStageWork(mapId: string): WorkItem[] {
  return useShownWork((item) => item.state === 'running' && (item.area === PLAY_WORK_AREA || item.subject === mapId))
}

/** Whether the stage can't show its place at all yet: the map in view isn't drawn yet, or has no chunks while work on it runs. */
export function stageVeiled(shown: boolean, stocked: boolean, work: readonly WorkItem[]): boolean {
  return !shown || (!stocked && work.length > 0)
}
