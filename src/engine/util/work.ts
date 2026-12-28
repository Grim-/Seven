import { WorkTracker, type WorkItem } from '@shared/work'
import { reportError } from './report'

/** How often step-by-step progress is pushed to the window at most (ms); starts and ends go at once. */
const PUSH_EVERY_MS = 100

let sink: ((items: readonly WorkItem[]) => void) | null = null
let waiting: ReturnType<typeof setTimeout> | null = null
let shownStates = ''

/** The engine's work: everything it does that takes a while reports here, and the window is told (`work.changed`). */
export const engineWork = new WorkTracker({ prefix: 'engine-', failed: (item, err) => reportError('warning', item.area, err, item.label) })

/** Where the engine's work goes when it changes: steps at most every `PUSH_EVERY_MS`, starts and ends at once. */
export function setWorkSink(push: (items: readonly WorkItem[]) => void): void {
  sink = push
  push(engineWork.list())
}

engineWork.listen((items) => {
  const states = items.map((item) => `${item.id}:${item.state}`).join('|')
  const now = states !== shownStates
  shownStates = states
  if (now) {
    if (waiting) clearTimeout(waiting)
    waiting = null
    sink?.(items)
    return
  }
  waiting ??= setTimeout(() => {
    waiting = null
    sink?.(engineWork.list())
  }, PUSH_EVERY_MS)
})
