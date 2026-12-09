import { useEffect } from 'react'
import { create } from 'zustand'
import type { StoryboardRunState } from '@shared/game/storyboards/run'
import { engine, on } from '../../../lib/ipc'
import { noteFailure } from '../../../store/problems'

interface RunsState {
  runs: StoryboardRunState[]
  refresh: () => void
}

const useRuns = create<RunsState>((set) => ({
  runs: [],
  refresh: () => {
    engine('storyboards.runs.all')
      .then((runs) => set({ runs: runs.filter((r) => r.status === 'running' || r.status === 'waiting') }))
      .catch(noteFailure('storyboards', 'Could not list running storyboards'))
  }
}))

let watchers = 0
let stop: (() => void) | null = null

/** Storyboard runs that are still going (running or waiting), in every save and chat, kept live. */
export function useStoryboardRuns(): StoryboardRunState[] {
  useEffect(() => {
    watchers += 1
    if (watchers === 1) {
      const refresh = () => useRuns.getState().refresh()
      const offs = [on('storyboards.runChanged', refresh), on('storyboards.runEnded', refresh)]
      stop = () => offs.forEach((off) => off())
      refresh()
    }
    return () => {
      watchers -= 1
      if (watchers === 0) {
        stop?.()
        stop = null
      }
    }
  }, [])
  return useRuns((s) => s.runs)
}
