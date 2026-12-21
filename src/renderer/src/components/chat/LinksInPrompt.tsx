import { useEffect, useMemo, useState } from 'react'
import { Link2, RefreshCw } from 'lucide-react'
import type { HydratedHow, HydratedRow, HydrationView } from '@shared/types'
import { showName } from '@shared/ids'
import { GraphCanvasSlate } from '../nodeGraph'
import { StatusBadge, Tooltip, type Tone } from '../ui'
import { engine } from '../../lib/ipc'
import { useConversation } from '../../lib/conversation'
import { noteFailure } from '../../store/problems'
import { openSevenLink } from '../../lib/links'
import { referenceHref } from '@shared/text'
import { cn } from '../../lib/cn'

const HOW: Record<HydratedHow, { label: string; tone: Tone; detail: string }> = {
  full: { label: 'Filled in', tone: 'ok', detail: 'The whole entry went into the prompt.' },
  brief: { label: 'Briefed', tone: 'idle', detail: 'It sits inside another entry, so only its brief went in.' },
  link: { label: 'Link only', tone: 'warn', detail: 'The agent already had it, so only the link went in.' }
}

const WHERE: Record<HydratedRow['where'], string> = {
  instructions: 'Opening instructions',
  message: 'Your message',
  tool: 'Tool result'
}

/**
 * Floating, draggable/dockable Slate showing every entry linked or hydrated into this chat's prompt
 * (styled to match PromptPeek — zero heavy modal dialogs).
 */
export function LinksInPromptSlate({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sessionId } = useConversation()
  const [view, setView] = useState<HydrationView | null>(null)
  const [filterHow, setFilterHow] = useState<HydratedHow | null>(null)
  const [loading, setLoading] = useState(false)

  const reload = () => {
    if (!sessionId) {
      setView({ cooldown: 0, rows: [] })
      return
    }
    setLoading(true)
    void engine('sessions.hydration', { id: sessionId })
      .then((v) => setView(v))
      .catch(noteFailure('chat', 'Could not read what this chat filled in', () => setView(null)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!open) return
    reload()
  }, [open, sessionId])

  const rows = view?.rows ?? []
  const visible = useMemo(() => (filterHow ? rows.filter((r) => r.how === filterHow) : rows), [rows, filterHow])
  const counts = useMemo(() => {
    const c = { full: 0, brief: 0, link: 0, gone: 0 }
    for (const r of rows) {
      c[r.how]++
      if (!r.inContext) c.gone++
    }
    return c
  }, [rows])

  return (
    <GraphCanvasSlate
      open={open}
      storageKey="chat.linksInPrompt.v1"
      title={`Links in prompt${rows.length ? ` (${rows.length})` : ''}`}
      defaultCorner="top-right"
      defaultWidth={440}
      defaultHeight={420}
      minWidth={320}
      onClose={onClose}
    >
      <div className="flex h-full min-h-0 flex-col font-ui text-[11.5px]">
        {/* Compact PromptPeek-style summary & filter strip */}
        <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/40 tone-panel-35 px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px] text-dim">
            <span className="min-w-0 truncate">
              {view?.cooldown
                ? `Recall cooldown: ${view.cooldown} turn${view.cooldown === 1 ? '' : 's'}`
                : 'Recall cooldown: 0 (every link filled in)'}
              {counts.gone > 0 ? ` · ${counts.gone} out of context` : ''}
            </span>
            <button
              type="button"
              title="Refresh linked entries"
              onClick={reload}
              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center text-dim hover:text-accent"
            >
              <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
            </button>
          </div>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              {(['full', 'brief', 'link'] as const).map((how) => {
                if (!counts[how]) return null
                const active = filterHow === how
                return (
                  <button
                    key={how}
                    type="button"
                    onClick={() => setFilterHow((cur) => (cur === how ? null : how))}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1 border px-1.5 py-0.5 transition-colors',
                      active ? 'border-accent bg-accent/15 text-ink' : 'border-line/50 tone-well-50 text-dim hover:text-ink'
                    )}
                  >
                    <span>{HOW[how].label}</span>
                    <span className="font-data opacity-75">{counts[how]}</span>
                  </button>
                )
              })}
              {filterHow && (
                <button
                  type="button"
                  onClick={() => setFilterHow(null)}
                  className="cursor-pointer border border-line/50 px-1.5 py-0.5 text-dim hover:text-ink"
                >
                  Show all
                </button>
              )}
            </div>
          )}
        </div>

        {/* Clean PromptPeek-style card list */}
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
          {!view ? (
            <div className="px-1 py-4 text-[11px] text-dim">Loading…</div>
          ) : visible.length === 0 ? (
            <div className="border border-dashed border-line/45 tone-well-30 px-3 py-6 text-center text-[11.5px] text-dim">
              Nothing has been linked in this chat yet.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {visible.map((row, i) => {
                const [kind, id] = row.entry.split(/:(.*)/)
                const how = HOW[row.how] ?? HOW.full
                return (
                  <button
                    key={`${row.entry}:${row.part ?? ''}:${i}`}
                    type="button"
                    onClick={() => openSevenLink(referenceHref(kind, id))}
                    className="flex w-full cursor-pointer flex-col gap-1 border border-line/45 tone-panel-45 px-2.5 py-1.5 text-left transition-colors hover:border-accent/60 hover:bg-accent/[0.05]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('min-w-0 truncate text-[12px] font-semibold', row.inContext ? 'text-ink' : 'text-dim line-through')}>
                        {showName(row.title ?? id)}
                        {row.part && <span className="font-normal text-faint">#{row.part}</span>}
                      </span>
                      <Tooltip title={how.label} body={how.detail}>
                        <StatusBadge tone={how.tone}>{how.label}</StatusBadge>
                      </Tooltip>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-dim">
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="font-label text-[9.5px] caps-8 text-faint">{kind}</span>
                        <span className="text-faint">·</span>
                        <span>{WHERE[row.where]}</span>
                      </span>
                      <span className="shrink-0 font-data text-[10px] text-faint">
                        {row.turn === 0 ? 'start' : `turn ${row.turn}`}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </GraphCanvasSlate>
  )
}

export function LinksInPromptButton({
  open: controlledOpen,
  onToggle
}: {
  open?: boolean
  onToggle?: () => void
} = {}) {
  const [ownOpen, setOwnOpen] = useState(false)
  const controlled = controlledOpen !== undefined && onToggle !== undefined
  const open = controlled ? controlledOpen : ownOpen
  const toggle = () => (controlled ? onToggle() : setOwnOpen((v) => !v))

  return (
    <>
      <Tooltip title="Links in this prompt" side="bottom" body="Every entry this chat filled in, briefed inside another, or left as a link.">
        <button
          type="button"
          onClick={toggle}
          className={cn(
            'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center transition-colors',
            open ? 'text-accent' : 'text-dim hover:text-ink'
          )}
        >
          <Link2 className="h-4 w-4" />
        </button>
      </Tooltip>
      {!controlled && <LinksInPromptSlate open={ownOpen} onClose={() => setOwnOpen(false)} />}
    </>
  )
}
