import { RUN_STORYBOARD } from '@shared/game/components/action/storedPiece'
import { isNode, type Converted, type Node } from './pieceLists'

/** The piece that runs a Storyboard was stored under its Trigger Action name. */
export const OLD_RUN_STORYBOARD = 'action.useTriggerAction'
const OLD_NODE = 'run_trigger_action'

function convertNode(value: Node): { value: Node; count: number } {
  if (value.type === OLD_RUN_STORYBOARD) return { value: { ...value, type: RUN_STORYBOARD }, count: 1 }
  if (value.kind !== OLD_NODE) return { value, count: 0 }
  const data = isNode(value.data) ? value.data : {}
  const { triggerActionId, ...rest } = data
  const board = typeof triggerActionId === 'string' ? triggerActionId.trim() : ''
  const title = typeof value.title === 'string' && value.title.trim() && value.title !== 'Run Trigger Action' ? value.title : 'Run pieces'
  return { value: { ...value, kind: 'run_pieces', title, data: { ...rest, pieces: board ? [{ type: RUN_STORYBOARD, action: board }] : [] } }, count: 1 }
}

/** Every Use Trigger Action piece becomes Run Storyboard, and every Run Trigger Action node a Run pieces node running that Storyboard. */
export function convertRunStoryboard(value: unknown): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = convertRunStoryboard(v)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  const own = convertNode(value)
  let count = own.count
  const out: Node = {}
  for (const [k, v] of Object.entries(own.value)) {
    const r = convertRunStoryboard(v)
    count += r.count
    out[k] = r.value
  }
  return { value: out, count }
}
