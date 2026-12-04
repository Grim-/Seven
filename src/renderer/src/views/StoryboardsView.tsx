import { Film } from 'lucide-react'
import { StoryboardGraphEditor } from '../components/worlds/StoryboardGraphEditor'
import { registerKindUi } from '../registries/kinds'
import { useApp } from '../store/app'
import { useChatStoryboards } from '../store/chatStoryboards'

/** Home of the standalone (chat) storyboards: the same graph editor the Worlds tab uses, as a view of its own. */
export function StoryboardsView() {
  const boardId = useChatStoryboards((s) => s.editorBoardId)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-line tone-panel-90 px-4 py-2">
        <Film className="h-4 w-4 text-accent" />
        <span className="font-display text-[14px] font-bold text-ink">Storyboards</span>
      </div>
      <StoryboardGraphEditor worldId="" initialBoardId={boardId} />
    </div>
  )
}

export function openStoryboardEditor(storyboardId: string | null = null): void {
  useChatStoryboards.getState().openEditor(storyboardId)
  useApp.getState().setView('storyboards')
}

registerKindUi('storyboard', { open: (id) => openStoryboardEditor(id) })
