import type { ComponentDef } from '../core/registry'

/** One state something set that it can take back, and the effects that take it back. */
export interface Reversal {
  id: string
  label: string
  reason: string
  undo: ComponentDef[]
}
