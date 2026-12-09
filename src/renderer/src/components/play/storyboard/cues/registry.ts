import type { RunCue, StoryboardRunState } from '@shared/game/storyboards/run'
import { noteFailure, reportProblem } from '../../../../store/problems'

export interface RunCueContext {
  /** The world the run acts on, empty for a standalone run. */
  world: string
  /** The run's board title, used where a cue needs a heading. */
  title: string
}

export type RunCuePlayer = (data: Record<string, unknown>, ctx: RunCueContext) => void | Promise<void>

const players = new Map<string, RunCuePlayer>()

/** Each cue kind says how a screen plays it, from its own file. */
export function registerRunCue(kind: string, play: RunCuePlayer): void {
  players.set(kind, play)
}

/** Plays everything a run asked a screen to show, in the order it asked. */
export async function playRunCues(run: StoryboardRunState, ctx?: Partial<RunCueContext>): Promise<void> {
  const full: RunCueContext = { world: ctx?.world ?? run.world, title: ctx?.title ?? run.root.title }
  for (const cue of run.cues) await playRunCue(cue, full)
}

export async function playRunCue(cue: RunCue, ctx: RunCueContext): Promise<void> {
  const play = players.get(cue.kind)
  if (!play) {
    reportProblem({ severity: 'warning', area: 'storyboard', message: `No screen knows how to play a "${cue.kind}" cue` })
    return
  }
  try {
    await play(cue.data, ctx)
  } catch (err) {
    noteFailure('storyboard', `Could not play the "${cue.kind}" part of ${ctx.title}`)(err)
  }
}
