import { Film, Pencil, Play } from 'lucide-react'
import type { Storyboard } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { useLive } from '../../lib/useLive'
import { useApp } from '../../store/app'
import { useChatStoryboards } from '../../store/chatStoryboards'

/**
 * Compact `@storyboard:id` link card rendered in Chat messages, Stage, and Dashboard Widgets.
 * Displays the storyboard's purpose, tags, beat count, and 1-click Run / Edit actions.
 */
export function StoryboardChatCard({ id }: { id: string }) {
  const board = useLive<Storyboard | null>(
    () => engine('storyboards.get', { world: '', id }).catch(() => null),
    'storyboards.changed',
    [id]
  )

  if (!board) {
    return (
      <div className="shell-slate inline-flex items-center gap-2 border-l-2 border-l-accent px-3 py-2 text-[12px] text-dim">
        <Film className="h-3.5 w-3.5 text-accent" />
        <span>Storyboard: {id}</span>
      </div>
    )
  }

  return (
    <div className="shell-slate flex w-full max-w-md flex-col gap-2 border-l-2 border-l-accent p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-accent" />
          <div className="min-w-0">
            <div className="truncate font-display text-[13.5px] font-bold text-ink">{board.title}</div>
            <div className="font-ui text-[10px] text-dim">
              {board.nodes.length} node{board.nodes.length === 1 ? '' : 's'} ·{' '}
              {board.presentation === 'inline' ? 'Inline' : 'Stage'}
              {board.tags?.length ? ` · ${board.tags.map((tg) => `#${tg}`).join(' ')}` : ''}
            </div>
          </div>
        </div>
      </div>

      {board.description && (
        <p className="line-clamp-2 font-serif text-[12px] leading-snug text-dim">{board.description}</p>
      )}

      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => {
            useChatStoryboards.getState().launch(board.id, 'in_chat')
            useApp.getState().setView('chat')
          }}
          className="shell-slate flex h-7 items-center gap-1.5 border-l-2 border-l-accent px-2.5 font-display text-[11px] font-bold text-ink hover:text-accent cursor-pointer"
        >
          <Play className="h-3 w-3 text-accent" />
          Run Storyboard
        </button>
        <button
          type="button"
          onClick={() => openEntry('storyboard', board.id)}
          className="flex h-7 items-center gap-1 px-2 text-[11px] text-dim hover:text-ink cursor-pointer"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </button>
      </div>
    </div>
  )
}
