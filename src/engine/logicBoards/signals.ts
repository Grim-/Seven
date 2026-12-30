import { thingRefOf } from '@shared/effects'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { startRun } from '../storyboards/runner'
import { runLines } from '../storyboards/cues'
import { noteFailure } from '../util/report'
import { toPlay } from '../worlds/playScreen'
import { storyboards } from '../worlds/storyboards'
import { runLogicBoardLive, type RunLogicBoardLiveRequest } from './runner'
import { BoardThings } from './things'

/** How many boards and signals may set each other off in a row. */
const MAX_SIGNAL_CHAIN = 12

/** What `linkPath` holds once a signal has set something off. */
export const signalStep = (signal: string): string => `signal:${signal}`

/** A signal with where and by whom it was sent, for the boards that hear it. */
export type SentSignal = Pick<RunLogicBoardLiveRequest, 'worldId' | 'triggererId' | 'sourceId' | 'position' | 'activeMapRef'> & {
  signal: string
  payload: string
  linkPath: readonly string[]
}

/** Runs every board of the World that listens for a signal, one after another, and says what each did. */
export async function sendSignal(sent: SentSignal): Promise<{ ok: boolean; summary: string; log: string[] }> {
  const { worldId, signal, linkPath } = sent
  const step = signalStep(signal)
  if (linkPath.includes(step)) return { ok: false, summary: `Signal "${signal}" was not sent again: it is what set this off.`, log: [] }
  if (linkPath.length >= MAX_SIGNAL_CHAIN) return { ok: false, summary: `Signal "${signal}" was not sent: ${MAX_SIGNAL_CHAIN} boards and signals have set each other off already.`, log: [] }

  const listeners = storyboards.list(worldId).filter((board) => board.trigger.signals?.includes(signal))
  const heard = { ...sent, linkPath: [...linkPath, step] }
  const log: string[] = []
  const failed: string[] = []
  for (const board of listeners) {
    try {
      log.push(...(isLogicBoard(board) || isTypedLogicGraph(board) ? await runLogic(board, heard) : runStory(board, heard)))
    } catch (err) {
      noteFailure(err, 'logicBoard', `Could not run "${board.title}" for signal "${signal}"`)
      failed.push(board.title)
    }
  }
  const ran = listeners.map((b) => b.title).filter((title) => !failed.includes(title))
  const summary = [
    `Sent signal "${signal}": ${ran.length ? `ran ${ran.join(', ')}` : 'nothing ran'}.`,
    ...(failed.length ? [`Could not run ${failed.join(', ')}.`] : [])
  ].join(' ')
  return { ok: !failed.length, summary, log }
}

async function runLogic(board: Storyboard, sent: SentSignal): Promise<string[]> {
  return (await runLogicBoardLive({ ...sent, boardId: board.id })).appliedLog
}

/** Runs a Storyboard in the engine; an open Play View shows what it has to show, and its screen when it waits for the player. */
function runStory(board: Storyboard, { worldId, triggererId, sourceId, linkPath }: SentSignal): string[] {
  const things = new BoardThings(worldId)
  const actorSheet = triggererId && things.isCharacter(triggererId) ? triggererId : null
  const { run } = startRun({
    world: worldId,
    storyboardId: board.id,
    caller: {
      kind: 'play',
      ref: board.title,
      actorSheet,
      linkPath: [...linkPath],
      caster: sourceId && things.nameOf(sourceId) !== null ? thingRefOf(sourceId) : null,
      ...(actorSheet ? { target: { sheet: actorSheet } } : {})
    }
  })
  toPlay('play.storyboard', { worldId, storyboardId: board.id, run })
  return runLines(run)
}
