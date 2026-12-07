import { Film } from 'lucide-react'
import { StoryboardGraphEditor } from '../components/worlds/StoryboardGraphEditor'
import { showInData } from '../lib/library'
import { useChatStoryboards } from '../store/chatStoryboards'

/** Legacy direct view wrapper (redirects should use Data -> Storyboards via `openStoryboardEditor`). */
export function StoryboardsView() {
  const boardId = useChatStoryboards((s) => s.editorBoardId)
  const slash = boardId?.indexOf('/') ?? -1
  const worldId = slash > 0 && boardId ? boardId.slice(0, slash) : ''
  const cleanId = slash > 0 && boardId ? boardId.slice(slash + 1) : boardId
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-line tone-panel-90 px-4 py-2">
        <Film className="h-4 w-4 text-accent" />
        <span className="font-display text-[14px] font-bold text-ink">Storyboards</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <StoryboardGraphEditor worldId={worldId} initialBoardId={cleanId} />
      </div>
    </div>
  )
}

export function openStoryboardEditor(storyboardId: string | null = null): void {
  useChatStoryboards.getState().setPickerOpen(false)
  showInData({ kind: 'storyboard', id: storyboardId || 'all' })
}
