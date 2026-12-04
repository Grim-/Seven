import { useMemo, useState } from 'react'
import { Film, MessageSquarePlus, Pencil, Play, Plus, Search, X } from 'lucide-react'
import type { Storyboard, StoryboardStarterKind } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useChatStoryboards } from '../../store/chatStoryboards'
import { toast } from '../../store/toasts'

/**
 * Fast searchable Storyboard Picker Popover anchored directly above the Chat Composer
 * (triggered by the Composer `Film` tool button).
 * Supports both running right inside the current chat AND launching a fresh chat!
 */
export function StoryboardComposerPopover({
  hasActiveSession,
  embedded = false,
  onClose
}: {
  hasActiveSession: boolean
  embedded?: boolean
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const launch = useChatStoryboards((s) => s.launch)
  const setPickerOpen = useChatStoryboards((s) => s.setPickerOpen)
  const boards =
    useLive<Storyboard[]>(() => engine('storyboards.list', { world: '' }).catch(() => []), 'storyboards.changed', []) ?? []

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return boards
    return boards.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        (b.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
    )
  }, [boards, query])

  const createQuick = async (starter: StoryboardStarterKind) => {
    try {
      const created = await engine('storyboards.createStarter', { world: '', starter })
      onClose()
      openEntry('storyboard', created.id)
      toast.success('Storyboard Created', `Opened "${created.title}" in the Graph Editor.`)
    } catch (err) {
      failed('Could not create storyboard')(err)
    }
  }

  return (
    <div
      className={
        embedded
          ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
          : 'shell-slate flex max-h-[60vh] flex-col overflow-hidden border border-accent/55 shadow-2xl'
      }
    >
      {!embedded && (
        <div className="flex items-center justify-between gap-2 border-b border-line/40 tone-well-80 px-3 py-2">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-accent" />
            <span className="font-display text-[13px] font-bold text-ink">Run a Storyboard</span>
            <span className="font-ui text-[10.5px] text-dim">
              {hasActiveSession ? 'Returns directly into this chat' : 'Starts a new chat'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose()
                setPickerOpen(true)
              }}
              className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
            >
              Studio
            </button>
            <button type="button" onClick={onClose} className="text-dim hover:text-ink cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-line/35 tone-well-50 px-3 py-1.5">
        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-faint" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter storyboards by name, purpose, or #tag…"
            className="h-7 w-full border border-line/55 tone-panel-85 pl-7 pr-2 text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void createQuick('decision')}
          className="shell-slate flex h-7 items-center gap-1 px-2 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
        >
          <Plus className="h-3 w-3 text-accent" />
          New
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2.5">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-[12px] text-dim">
            <p>{boards.length === 0 ? 'No storyboards yet.' : 'No matching storyboards.'}</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={() => void createQuick('prelude')}
                className="shell-slate px-2.5 py-1 text-[11px] font-semibold text-accent hover:brightness-110 cursor-pointer"
              >
                + Chat Prelude
              </button>
              <button
                type="button"
                onClick={() => void createQuick('decision')}
                className="shell-slate px-2.5 py-1 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
              >
                + Quick Decision
              </button>
              <button
                type="button"
                onClick={() => void createQuick('action')}
                className="shell-slate px-2.5 py-1 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
              >
                + Action Check
              </button>
            </div>
          </div>
        ) : (
          filtered.map((board) => (
            <div
              key={board.id}
              className="shell-slate flex items-center justify-between gap-3 border-l-2 border-l-accent/65 px-3 py-2 hover:border-l-accent"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="truncate font-display text-[13px] font-bold text-ink">{board.title}</span>
                  <span className="shrink-0 font-data text-[9.5px] text-faint">
                    {board.nodes.length} nodes
                  </span>
                  {board.tags?.slice(0, 2).map((tg) => (
                    <span key={tg} className="shrink-0 font-ui text-[9.5px] text-accent-soft">
                      #{tg}
                    </span>
                  ))}
                </div>
                {board.description && (
                  <p className="line-clamp-1 text-[11px] text-dim">{board.description}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="Edit graph"
                  onClick={() => {
                    onClose()
                    openEntry('storyboard', board.id)
                  }}
                  className="flex h-7 w-7 items-center justify-center text-dim hover:text-ink cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {hasActiveSession && (
                  <button
                    type="button"
                    title="Start a brand-new chat from this storyboard"
                    onClick={() => {
                      onClose()
                      launch(board.id, 'new_chat')
                    }}
                    className="shell-slate flex h-7 items-center gap-1 px-2 text-[10.5px] font-semibold text-dim hover:text-ink cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3 w-3" />
                    New
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    launch(board.id, hasActiveSession ? 'in_chat' : 'new_chat')
                  }}
                  className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 font-display text-[11px] font-bold text-ink hover:text-accent cursor-pointer"
                >
                  <Play className="h-3 w-3 text-accent" />
                  {hasActiveSession ? 'Run Here' : 'Start Chat'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

/**
 * Compact quick-launch Storyboard shelf shown inside `ThreadPrimitive.Empty` on a blank New Chat screen
 * so new users immediately discover they can jump-start any chat from a Storyboard.
 */
export function StoryboardEmptyQuickLaunch() {
  const launch = useChatStoryboards((s) => s.launch)
  const setPickerOpen = useChatStoryboards((s) => s.setPickerOpen)
  const boards =
    useLive<Storyboard[]>(() => engine('storyboards.list', { world: '' }).catch(() => []), 'storyboards.changed', []) ?? []

  return (
    <div className="mx-auto mt-4 flex w-full max-w-2xl flex-col gap-2 px-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-label text-[10px] font-bold caps-8 text-accent-soft">
          <Film className="h-3.5 w-3.5 text-accent" />
          Jump-Start with a Storyboard
        </span>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="font-ui text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
        >
          {boards.length > 0 ? `Browse all (${boards.length}) · Create` : 'Create Storyboard →'}
        </button>
      </div>

      {boards.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {boards.slice(0, 4).map((board) => (
            <button
              key={board.id}
              type="button"
              onClick={() => launch(board.id, 'new_chat')}
              className="shell-slate flex flex-col gap-1 border-l-2 border-l-accent/65 px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-l-accent cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-display text-[12.5px] font-bold text-ink">{board.title}</span>
                <Play className="h-3 w-3 shrink-0 text-accent" />
              </div>
              <p className="line-clamp-2 text-[11px] leading-snug text-dim">
                {board.description || `${board.nodes.length} interactive nodes · Click to begin`}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
