import { useEffect, useState } from 'react'
import { Link2 } from 'lucide-react'
import type { HydratedHow, HydratedRow, HydrationView } from '@shared/types'
import { showName } from '@shared/ids'
import { GridRow, GridTable, Modal, StatusBadge, Tooltip, type Tone } from '../ui'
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

function Rows({ view }: { view: HydrationView }) {
  if (!view.rows.length) return <GridRow><span className="col-span-5 py-2 text-[12.5px] text-dim">Nothing has been linked in this chat yet.</span></GridRow>
  return (
    <>
      {view.rows.map((row, i) => {
        const [kind, id] = row.entry.split(/:(.*)/)
        const how = HOW[row.how] ?? HOW.full
        return (
          <GridRow key={`${row.entry}:${row.part ?? ''}:${i}`} onClick={() => openSevenLink(referenceHref(kind, id))}>
            <span className={cn('truncate font-ui text-[12.5px]', row.inContext ? 'text-ink' : 'text-dim')}>
              {showName(row.title ?? id)}
              {row.part && <span className="text-faint">#{row.part}</span>}
            </span>
            <span className="truncate font-label text-[10.5px] caps-8 text-faint">{kind}</span>
            <Tooltip title={how.label} body={how.detail}>
              <StatusBadge tone={how.tone}>{how.label}</StatusBadge>
            </Tooltip>
            <span className="truncate text-[12px] text-dim">{WHERE[row.where]}</span>
            <span className="text-right text-[12px] text-faint">{row.turn === 0 ? 'start' : `turn ${row.turn}`}</span>
          </GridRow>
        )
      })}
    </>
  )
}

export function LinksInPromptPanel({ onClose }: { onClose: () => void }) {
  const { sessionId } = useConversation()
  const [view, setView] = useState<HydrationView | null>(null)
  useEffect(() => {
    if (!sessionId) return setView({ cooldown: 0, rows: [] })
    let live = true
    void engine('sessions.hydration', { id: sessionId })
      .then((v) => live && setView(v))
      .catch(noteFailure('chat', 'Could not read what this chat filled in', () => live && setView(null)))
    return () => {
      live = false
    }
  }, [sessionId])
  const gone = view?.rows.filter((r) => !r.inContext).length ?? 0
  return (
    <Modal open title="Links in this prompt" onClose={onClose} wide>
      <div className="flex min-h-0 flex-col gap-2">
        <p className="text-[12.5px] text-dim">
          {view?.cooldown
            ? `An entry already filled in is left as a link for ${view.cooldown} of your turns (the agent's Recall cooldown), then filled in again.`
            : 'Recall cooldown is 0 for this agent, so every link is filled in each time. Raise it in Agents to stop entries being sent twice.'}
          {gone > 0 && ` ${gone} of these are no longer in context, so linking them again fills them in.`}
        </p>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <GridTable
            id="chat.linksInPrompt"
            columns={[
              { label: 'Entry', width: 'minmax(10rem,1.4fr)' },
              { label: 'Kind', width: '7rem' },
              { label: 'How', width: '8rem' },
              { label: 'From', width: '10rem' },
              { label: 'When', width: '6rem', right: true }
            ]}
          >
            {view ? <Rows view={view} /> : null}
          </GridTable>
        </div>
      </div>
    </Modal>
  )
}

export function LinksInPromptButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Tooltip title="Links in this prompt" side="bottom" body="Every entry this chat filled in, briefed inside another, or left as a link.">
        <button onClick={() => setOpen(true)} className="flex h-7 w-7 items-center justify-center text-dim hover:text-ink">
          <Link2 className="h-4 w-4" />
        </button>
      </Tooltip>
      {open && <LinksInPromptPanel onClose={() => setOpen(false)} />}
    </>
  )
}
