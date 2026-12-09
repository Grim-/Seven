import type { StoryboardRunState } from '@shared/game/storyboards/run'
import { focusedConversation } from '../../../lib/conversation'
import { useApp } from '../../../store/app'
import { useChatStoryboards } from '../../../store/chatStoryboards'
import { usePlayHandoff } from '../../../store/playHandoff'
import { usePlayMode } from '../../play/state/playModeStore'

/**
 * Puts a paused run back on the screen it belongs to, where it left off: a world's run in Play View,
 * a chat's run in Chat View (on the chat it was started from).
 */
export function resumeStoryboardRun(run: StoryboardRunState): void {
  const ref = { id: run.id, saveId: run.saveId }
  if (run.world.trim()) {
    usePlayHandoff.getState().request({ worldId: run.world, keepSave: true })
    if (run.inline) usePlayMode.getState().enterInlineStoryboard(run.root, { run: ref })
    else usePlayMode.getState().enterStoryboard(run.storyboardId, { run: ref })
    useApp.getState().setView('play')
    return
  }
  if (run.sessionId) focusedConversation()?.go(run.sessionId)
  useChatStoryboards.getState().resume(run.storyboardId, ref)
  useApp.getState().setView('chat')
}
