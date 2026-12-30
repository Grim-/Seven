import type { LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import { strOf } from '../read'

/** The flag a counting node's Key names and the number on it (0 when never saved); null once the node has said why it cannot be counted on. */
export function countedFlag(io: LogicNodeIO, label: string): { key: string; count: number } | null {
  const key = strOf(io.input('key')).trim()
  const kept = key ? io.env.services.getFlag(key) : undefined
  const count = Number(kept ?? 0)
  if (key && Number.isFinite(count)) return { key, count }
  const why = key ? `${label}: "${key}" holds "${String(kept)}", which is not a number` : `${label} has an empty Key`
  io.issue(why)
  io.note(why, 'fail')
  return null
}
