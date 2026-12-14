import { useMemo, useState } from 'react'
import { LayoutDashboard, Library, MessageSquare, MessageSquarePlus, Plus } from 'lucide-react'
import { isGameplayScene } from '@shared/almanac'
import { failed } from '../../../lib/notify'
import { useWidgetChoices } from '../../dashboards/useWidgetChoices'
import { keepNewOnTop, keepSourceOnTop } from './keepOnTop'
import { useDashboards } from '../../../store/dashboards'
import { useSessions } from '../../../store/sessions'
import { useScreenSlates } from '../../../store/screenSlates'
import { EmptyState, SearchBox } from '../../ui'
import { LauncherSection } from './LauncherSection'
import { LauncherRow, LauncherTile } from './LauncherTile'
import { SlateWindowCard } from './SlateWindowCard'

const has = (text: string, q: string) => !q || text.toLowerCase().includes(q)

/**
 * The slate launcher: every slate kept on top as a window card, and everything you can keep on top
 * (a new chat, any chat, any dashboard widget, anything in the library), all searchable from one box.
 */
export function SlateLauncher({ onPickLibrary, onDone }: { onPickLibrary: () => void; onDone: () => void }) {
  const slates = useScreenSlates((s) => s.slates)
  const sessions = useSessions((s) => s.list)
  const boards = useDashboards((s) => s.list)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const add = useScreenSlates((s) => s.add)

  const open = (body: Parameters<typeof add>[0], title: string) => {
    add(body, title)
    onDone()
  }

  const liveSessionIds = useMemo(() => new Set(sessions.map((s) => s.id)), [sessions])
  const windows = slates.filter((s) => {
    if (s.body.kind === 'chat' && typeof s.body.sessionId === 'string' && s.body.sessionId && !liveSessionIds.has(s.body.sessionId)) {
      return false
    }
    return has(s.title, q)
  })
  const chats = useMemo(
    () =>
      sessions
        .filter((s) => !isGameplayScene(s.scene) && has(s.title || 'Untitled chat', q))
        .slice(0, q ? 12 : 6),
    [sessions, q]
  )
  const widgetBoards = useMemo(
    () =>
      boards
        .map((b) => ({ board: b, widgets: b.widgets.filter((w) => has(`${b.name} ${w.title || w.source.kind}`, q)) }))
        .filter((g) => g.widgets.length),
    [boards, q]
  )
  const glances = useWidgetChoices('glances')
  const widgets = useWidgetChoices('widgets')
  const glanceList = glances.choices.filter((c) => has(`${c.title} ${c.heading}`, q))
  const widgetList = widgets.choices.filter((c) => has(`${c.title} ${c.heading}`, q))
  const createList = widgets.creates.filter((c) => has(c.label, q))
  const keep = (run: () => Promise<void>) => {
    onDone()
    void run().catch(failed('Could not keep it on top'))
  }
  const nothing = q && !windows.length && !chats.length && !widgetBoards.length && !glanceList.length && !widgetList.length && !createList.length

  return (
    <div className="flex max-h-[min(42rem,75vh)] w-[min(36rem,92vw)] flex-col">
      <header className="flex shrink-0 flex-col gap-2 border-b border-line/50 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-label text-[11px] font-bold caps-16 text-accent">Slates</span>
          <span className="font-ui text-[10.5px] text-faint">
            {slates.length ? `${slates.filter((s) => s.open).length} of ${slates.length} on screen` : 'Keep anything on top of your work'}
          </span>
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="Find a slate, chat or widget…" />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
        {nothing && <EmptyState title="Nothing matches">Try another word, or pick from the library.</EmptyState>}

        {windows.length > 0 && (
          <LauncherSection title="On top" aside={<span className="font-data text-[10px] text-faint">{windows.length}</span>}>
            <div className="grid grid-cols-2 gap-1.5">
              {windows.map((slate) => (
                <SlateWindowCard key={slate.id} slate={slate} />
              ))}
            </div>
          </LauncherSection>
        )}

        {!q && (
          <LauncherSection title="Keep on top">
            <div className="grid grid-cols-3 gap-1.5">
              <LauncherTile accent icon={<MessageSquarePlus />} title="New chat" hint="A fresh chat beside what you are doing" onClick={() => open({ kind: 'chat', sessionId: null }, 'New chat')} />
              <LauncherTile
                icon={<Library />}
                title="From the library"
                hint="Any page, sheet, world or file"
                onClick={() => {
                  onPickLibrary()
                  onDone()
                }}
              />
              <LauncherTile
                icon={<LayoutDashboard />}
                title="A widget"
                hint={`${widgets.choices.length + widgets.creates.length} kinds, ${glances.choices.length} glances`}
                onClick={() => document.getElementById('slate-launcher-widgets')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              />
            </div>
          </LauncherSection>
        )}

        {glanceList.length > 0 && (
          <LauncherSection title="Glances" aside={<span className="font-data text-[10px] text-faint">{glanceList.length}</span>}>
            <div className="grid grid-cols-3 gap-1.5">
              {glanceList.map((c) => (
                <LauncherTile
                  key={c.key}
                  icon={c.icon}
                  title={c.title}
                  hint={c.heading}
                  onClick={() => {
                    const source = c.source()
                    if (source) keep(() => keepSourceOnTop(source, c.title))
                  }}
                />
              ))}
            </div>
          </LauncherSection>
        )}

        {(widgetList.length > 0 || createList.length > 0) && (
          <div id="slate-launcher-widgets">
            <LauncherSection title="Widgets" aside={<span className="font-data text-[10px] text-faint">{widgetList.length + createList.length}</span>}>
              <div className="grid grid-cols-2 gap-x-1.5">
                {createList.map((c) => (
                  <LauncherRow key={`new:${c.kind}`} icon={c.icon ?? <Plus />} title={c.label} detail="New" onClick={() => keep(() => keepNewOnTop(c.kind, c.label))} />
                ))}
                {widgetList.map((c) => (
                  <LauncherRow
                    key={c.key}
                    icon={c.icon}
                    title={c.title}
                    detail={c.heading}
                    onClick={() => {
                      const source = c.source()
                      if (source) keep(() => keepSourceOnTop(source, c.title))
                    }}
                  />
                ))}
              </div>
            </LauncherSection>
          </div>
        )}

        {chats.length > 0 && (
          <LauncherSection title={q ? 'Chats' : 'Recent chats'}>
            <div className="grid grid-cols-2 gap-x-1.5">
              {chats.map((s) => (
                <LauncherRow key={s.id} icon={<MessageSquare />} title={s.title || 'Untitled chat'} onClick={() => open({ kind: 'chat', sessionId: s.id }, s.title || 'Chat')} />
              ))}
            </div>
          </LauncherSection>
        )}

        {widgetBoards.length > 0 && (
          <div className="flex flex-col gap-3">
            {widgetBoards.map(({ board, widgets: onBoard }) => (
              <LauncherSection key={board.id} title={`On ${board.name}`} aside={<span className="font-data text-[10px] text-faint">{onBoard.length}</span>}>
                <div className="grid grid-cols-2 gap-x-1.5">
                  {onBoard.map((w) => (
                    <LauncherRow
                      key={w.id}
                      icon={<LayoutDashboard />}
                      title={w.title || w.source.kind}
                      detail={w.source.kind}
                      onClick={() => open({ kind: 'widget', dashboardId: board.id, widgetId: w.id }, w.title || w.source.kind)}
                    />
                  ))}
                </div>
              </LauncherSection>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
