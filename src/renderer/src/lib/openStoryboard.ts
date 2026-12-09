import { showInData } from './library'
import { useChatStoryboards } from '../store/chatStoryboards'

/** Storyboards are a kind, so they open in Data like every other kind. */
export function openStoryboardEditor(storyboardId: string | null = null): void {
  useChatStoryboards.getState().setPickerOpen(false)
  showInData({ kind: 'storyboard', id: storyboardId || 'all' })
}
