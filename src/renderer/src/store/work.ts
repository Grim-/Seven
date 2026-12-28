import { create } from 'zustand'
import { WorkTracker, type WorkItem } from '@shared/work'
import { engine } from '../lib/ipc'
import { allowedRequest } from '../lib/transport'
import { reportFailure } from './problems'

/** The window's own work (chunks it loads, fills, edits in batches…): reported here, joined with the engine's in `useWork`. */
export const windowWork = new WorkTracker({ prefix: 'window-', failed: (item, err) => reportFailure(item.area, err, 'warning') })

interface WorkState {
  /** The engine's work, as it last said. */
  engine: WorkItem[]
  /** The window's work. */
  window: WorkItem[]
}

/** All work, the engine's and the window's; `allWork` lists it by start. */
export const useWork = create<WorkState>(() => ({ engine: [], window: windowWork.list() }))

windowWork.listen((items) => useWork.setState({ window: [...items] }))

/** Every piece of work listed now, engine and window, oldest first. */
export function allWork(state: WorkState): WorkItem[] {
  return [...state.engine, ...state.window].sort((a, b) => a.started - b.started)
}

/** The engine's work as it says it changed (`work.changed`). */
export function engineWorkChanged(items: WorkItem[]): void {
  useWork.setState({ engine: items })
}

/** Reads what the engine is doing now (for a window that opens while work runs). */
export async function loadEngineWork(): Promise<void> {
  if (!allowedRequest('engine', 'work.list')) return
  useWork.setState({ engine: await engine('work.list', {}) })
}

/** Cancels a piece of work, the window's or the engine's. */
export async function cancelWork(item: WorkItem): Promise<void> {
  if (windowWork.cancel(item.id)) return
  await engine('work.cancel', { id: item.id })
}

/** Takes ended work off the list, the window's or the engine's. */
export async function dismissWork(item: WorkItem): Promise<void> {
  if (windowWork.dismiss(item.id)) return
  await engine('work.dismiss', { id: item.id })
}
