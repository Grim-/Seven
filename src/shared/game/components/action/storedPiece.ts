import type { ComponentDef } from '../../core/registry'

export const RUN_STORYBOARD = 'action.runStoryboard'

export function storedPiece(id: string | null, on: string): ComponentDef[] {
  return id ? [{ type: RUN_STORYBOARD, on, action: id }] : []
}
