import type { WorkItem } from '@shared/work'
import { allWork, useWork } from '../../store/work'

/**
 * The newest piece of work `pick` keeps, the engine's or the window's, running or just ended (null when none): for a
 * screen that shows the work of its own thing (a pack it downloads, a model it loads) the moment it starts.
 */
export function useLatestWork(pick: (item: WorkItem) => boolean): WorkItem | null {
  return useWork((state) => allWork(state).filter(pick).at(-1) ?? null)
}
