import { useEffect } from 'react'
import { create } from 'zustand'

/** Run ids wanting each screen, in the order they asked for it; `pauseRequest` asks the screen showing that run to pause it. */
export const useScreenRuns = create<{ queues: Record<string, string[]>; pauseRequest: string | null }>(() => ({
  queues: {},
  pauseRequest: null
}))

/** Asks whichever screen shows this run to pause it (leave the screen, keep the run waiting). */
export function requestRunPause(runId: string): void {
  useScreenRuns.setState({ pauseRequest: runId })
}

function enter(screen: string, runId: string): void {
  useScreenRuns.setState((s) => {
    const queue = s.queues[screen] ?? []
    return queue.includes(runId) ? s : { queues: { ...s.queues, [screen]: [...queue, runId] } }
  })
}

function leave(screen: string, runId: string): void {
  useScreenRuns.setState((s) => {
    const queue = s.queues[screen] ?? []
    if (!queue.includes(runId)) return s
    const next = queue.filter((id) => id !== runId)
    const queues = { ...s.queues }
    if (next.length) queues[screen] = next
    else delete queues[screen]
    return { queues }
  })
}

/**
 * One run at a time per screen: the first run that asked for this screen shows, the rest wait
 * their turn (a flag reaction firing in the middle of a cutscene doesn't steal the stage).
 */
export function useShowsRun(screen: string, runId: string | null): boolean {
  useEffect(() => {
    if (!runId) return
    enter(screen, runId)
    return () => leave(screen, runId)
  }, [screen, runId])
  return useScreenRuns((s) => !runId || (s.queues[screen]?.[0] ?? runId) === runId)
}
