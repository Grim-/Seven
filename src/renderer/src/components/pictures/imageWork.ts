import { IMAGE_WORK_AREA, MODEL_WORK_AREA, type ImageHostState } from '@shared/types'
import type { WorkItem } from '@shared/work'
import { useLatestWork } from '../work/useLatestWork'
import { itemProgress, workAmount } from '../work/shownWork'

/** What the image host is doing now, from its work: the newest running of its image job and its model loading. */
export function useImageWork(host: ImageHostState): WorkItem | null {
  return useLatestWork((item) => item.state === 'running' && (item.area === IMAGE_WORK_AREA || (item.area === MODEL_WORK_AREA && item.subject === host.modelId)))
}

/** That work as a line (what it does, how much) and how far along it is (0–1, null while it can't count). */
export function imageWorkStatus(work: WorkItem | null): { text: string; ratio: number | null } {
  if (!work) return { text: 'Generating image…', ratio: null }
  return { text: `${[work.phase ?? work.label, workAmount(work)].filter(Boolean).join(' · ')}…`, ratio: itemProgress(work) }
}
