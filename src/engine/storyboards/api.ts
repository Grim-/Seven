import type { Storyboard } from '@shared/game/storyboards'
import type {
  RunBranchStatus,
  RunCaller,
  RunValue,
  StoryboardRunOutcome,
  StoryboardRunRef,
  StoryboardRunState
} from '@shared/game/storyboards/run'
import { saveInPlay } from '../worlds/playLayer'
import { worlds } from '../worlds/store'
import type { RunContext } from './context'
import { ackRunCues, cancelRun, finishRunHere, resumeRun, startRun, updateRun } from './runner'
import { storyboardRuns } from './runs'

export interface StartRunParams {
  world: string
  storyboardId?: string
  board?: Storyboard | null
  caller: RunCaller
  sessionId?: string | null
  initialVars?: Record<string, RunValue> | null
  adopt?: boolean
  startNodeId?: string | null
  restart?: boolean
}

export interface RunPatchParams {
  run: StoryboardRunRef
  line?: string
  key?: string
  value?: RunValue | null
  entity?: string
  sessionId?: string | null
  nodeId?: string
  assetId?: string
}

/** Nothing to change when the run has already ended; screens send their last words either way. */
function change(ref: StoryboardRunRef, apply: (rt: RunContext) => void): StoryboardRunState | null {
  if (!storyboardRuns.find(ref)) return null
  return updateRun(ref, apply)
}

function patch(ref: StoryboardRunRef, apply: (state: StoryboardRunState) => void): StoryboardRunState | null {
  return change(ref, (rt) => apply(rt.run))
}

export const storyboardRunApi = {
  start: (req: StartRunParams): StoryboardRunOutcome => startRun(req),

  get: ({ run }: { run: StoryboardRunRef }): StoryboardRunState | null => storyboardRuns.find(run),

  /** Live runs a screen could pick up: a world's own, and the ones tied to a chat session. */
  waiting: ({ world, sessionId }: { world?: string; sessionId?: string | null }): StoryboardRunState[] => {
    const clean = world?.trim() ?? ''
    const saveId = clean && worlds.exists(clean) ? (saveInPlay(clean, true)?.id ?? null) : null
    return storyboardRuns.waitingFor({
      saveId,
      ...(world === undefined ? {} : { world: clean }),
      ...(sessionId === undefined ? {} : { sessionId })
    })
  },

  resume: ({ run, port, status }: { run: StoryboardRunRef; port: string; status?: RunBranchStatus }): StoryboardRunOutcome =>
    resumeRun(run, { port, status }),

  all: (): StoryboardRunState[] => storyboardRuns.all(),

  finishHere: ({ run }: { run: StoryboardRunRef }): StoryboardRunOutcome => finishRunHere(run),

  cancel: ({ run }: { run: StoryboardRunRef }): boolean => {
    if (!storyboardRuns.find(run)) return false
    cancelRun(run)
    return true
  },

  beat: ({ run, line }: RunPatchParams): StoryboardRunState | null =>
    patch(run, (state) => {
      const clean = (line ?? '').trim()
      if (clean) state.chronicle = [...state.chronicle, clean]
    }),

  setVar: ({ run, key, value }: RunPatchParams): StoryboardRunState | null =>
    key ? change(run, (rt) => rt.setFlag(key, value ?? null)) : null,

  addRef: ({ run, entity }: RunPatchParams): StoryboardRunState | null =>
    entity ? change(run, (rt) => rt.addRef(entity)) : null,

  setSession: ({ run, sessionId }: RunPatchParams): StoryboardRunState | null =>
    patch(run, (state) => {
      state.sessionId = sessionId ?? null
    }),

  patchImage: ({ run, nodeId, assetId }: RunPatchParams): StoryboardRunState | null =>
    patch(run, (state) => {
      if (!nodeId || !assetId) return
      state.board = {
        ...state.board,
        nodes: state.board.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, image: assetId } } : n))
      }
    }),

  ackCues: ({ run, cueIds }: { run: StoryboardRunRef; cueIds: string[] }): StoryboardRunState | null =>
    storyboardRuns.find(run) ? ackRunCues(run, cueIds) : null
}
