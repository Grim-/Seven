import { MODEL_WORK_AREA } from '@shared/types'
import type { WorkItem } from '@shared/work'
import { useLatestWork } from '../work/useLatestWork'
import { workAmount } from '../work/shownWork'

/** The load of model `modelId` while it runs (its work, `MODEL_WORK_AREA`), or null. */
export function useModelLoad(modelId: string | null): WorkItem | null {
  return useLatestWork((item) => item.area === MODEL_WORK_AREA && item.state === 'running' && item.subject === modelId)
}

/** A model load as a short label: "Loading…", or with how far it got when it can count ("Loading 3 of 8 …"). */
export function loadingLabel(load: WorkItem | null): string {
  const amount = load ? workAmount(load) : ''
  return amount ? `Loading ${amount}` : 'Loading…'
}
