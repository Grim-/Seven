import { Film, Pencil, Play, X } from 'lucide-react'
import type { Storyboard } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { resumeStoryboardRun } from '../shell/runs/resumeRun'
import { useStoryboardRuns } from '../shell/runs/useStoryboardRuns'
import { useScreenRuns } from './storyboard/screenRuns'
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
  const runs = useStoryboardRuns()
  const queues = useScreenRuns((s) => s.queues)
  const paused = runs.find(
    (r) => r.storyboardId === id && !r.world && r.status === 'waiting' && !Object.values(queues).some((q) => q.includes(r.id))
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
        {paused && (
          <>
            <button
              type="button"
              title={`Paused at "${paused.board.nodes.find((n) => n.id === paused.nodeId)?.title ?? 'a step'}"`}
              onClick={() => resumeStoryboardRun(paused)}
              className="shell-slate flex h-7 items-center gap-1.5 border-l-2 border-l-ok px-2.5 font-display text-[11px] font-bold text-ink hover:text-ok cursor-pointer"
            >
              <Play className="h-3 w-3 text-ok" />
              Resume
            </button>
            <button
              type="button"
              title="Exit the paused run"
              onClick={() =>
                void engine('storyboards.runs.cancel', { run: { id: paused.id, saveId: paused.saveId } }).catch(
                  failed('Could not exit the storyboard')
                )
              }
              className="flex h-7 items-center gap-1 px-2 text-[11px] text-dim hover:text-alert cursor-pointer"
            >
              <X className="h-3 w-3" />
              Exit
            </button>
          </>
        )}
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
