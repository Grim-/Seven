import type { LogicActionResult, LogicNodeIO, LogicRuntimeServices, PieceRun } from '../../../../extensions/logicBoards/nodes'
import { entityIdOf } from '../read'

/** Says on the node what came of something it asked for. What could not be done is an issue of the run too. */
export function tell<R extends LogicActionResult>(io: LogicNodeIO, came: R): R {
  if (!came.ok) io.issue(came.summary)
  io.note(came.summary, came.ok ? 'pass' : 'fail')
  return came
}

/** Runs game pieces as a spell or a lever would, and says what came of them. */
export function runPieces(io: LogicNodeIO, run: Pick<PieceRun, 'defs'> & Partial<PieceRun>): ReturnType<LogicRuntimeServices['runPieces']> {
  return tell(io, io.env.services.runPieces({ target: '', user: '', hears: [], fails: [], ...run }))
}

/** How much health pieces took or gave, whatever they were meant to. */
export const healthMoved = (ran: ReturnType<LogicRuntimeServices['runPieces']>): number =>
  ran.results.reduce((sum, { values }) => sum + Math.abs(Number(values.to ?? 0) - Number(values.from ?? 0)), 0)

/** Who or what is wired to Target; '' once `label` has said that nothing is. */
export function targetOf(io: LogicNodeIO, label: string): string {
  const id = entityIdOf(io.input('target'))
  if (!id) {
    io.issue(`${label} requires a wired Target entity`)
    io.note(`Skipped ${label}: Target is unwired`, 'fail')
  }
  return id
}
