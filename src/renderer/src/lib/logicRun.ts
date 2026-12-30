import type { EngineRequests } from '@shared/protocol'
import { toast } from '../store/toasts'

export type LogicRun = EngineRequests['logicBoards.runLive']['result']

/** Why a run ended early, by how it stopped. */
const STOPPED: Record<LogicRun['stoppedReason'], string | null> = {
  completed: null,
  empty: 'It has no On Trigger to start from.',
  'step-limit': 'It was stopped: it ran too many steps.'
}

export interface LogicRunReport {
  /** What it did. */
  lines: string[]
  /** What it could not do. */
  trouble: string[]
}

/** What a live Logic Board run did and what went wrong, in words. */
export function logicRunReport(run: LogicRun): LogicRunReport {
  const stopped = STOPPED[run.stoppedReason]
  const trouble = [...new Set([...run.issues.map((i) => i.message), ...(stopped ? [stopped] : [])])]
  const log = run.appliedLog.filter(Boolean)
  return { lines: (log.length ? log : run.steps.map((s) => s.summary)).filter((line) => !trouble.includes(line)), trouble }
}

/** Says how a live run a person asked for went; its problems come first, and are in Notifications already. */
export function toastLogicRun(title: string, run: LogicRun): LogicRunReport {
  const report = logicRunReport(run)
  const { lines, trouble } = report
  if (trouble.length) toast.info(`${title}: not everything worked`, trouble.slice(0, 3).join(' · '))
  else toast.success(`Ran ${title}`, lines.slice(0, 3).join(' · ') || `${run.steps.length} step(s)`)
  return report
}
