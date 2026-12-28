import { showInData } from './library'
import { useChatStoryboards } from '../store/chatStoryboards'

/** Storyboards are a kind, so they open in Data like every other kind. */
export function openStoryboardEditor(storyboardId: string | null = null): void {
  useChatStoryboards.getState().setPickerOpen(false)
  showInData({ kind: 'storyboard', id: storyboardId || 'all' })
}

/** Logic Boards are their own kind in Data, distinct from narrative Storyboards. */
export function openLogicBoardEditor(boardId: string | null = null): void {
  useChatStoryboards.getState().setPickerOpen(false)
  showInData({ kind: 'logic_board', id: boardId || 'all' })
}
