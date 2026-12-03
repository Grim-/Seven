import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Command, defaultFilter } from 'cmdk'
import { Brain, Dumbbell, FilePlus, Filter, FolderPlus, Globe, Lock, LockOpen, MessageSquarePlus, Search as SearchIcon, Terminal, X } from 'lucide-react'
import { hitDetail, type LibrarySection, type MemorySearchHit } from '@shared/types'
import { engine } from '../../lib/ipc'
import { KindIcon, openEntry, showInData } from '../../lib/library'
import { useAgents } from '../../store/agents'
import { noteKindFamilies } from '../../registries/kinds'
import { cn } from '../../lib/cn'
import { useApp } from '../../store/app'
import { useVault } from '../../store/vault'
import { useTools } from '../../store/tools'
import { useCommands } from '../../store/commands'
import { useActiveViewSearch, useViewSearchStore } from '../../store/viewSearch'
import { askNewFolder, askNewPage } from '../data/PageView'
import { openWorkout } from '../workout/Workout'
import { fillComposer } from '../chat/Thread'
import { showPage } from '../../views/PagesView'
import { useViewsIn } from '../../views/registry'
import { failed } from '../../lib/notify'
import { focusedConversation, openChat } from '../../lib/conversation'
import { useHasForm } from '../../lib/form'
import { useSheet } from '../../lib/sheet'
import { Sheet } from '../ui'
import { NavButton } from './NavButton'
import { noteFailure } from '../../store/problems'
import { matchesKeybind, useKeybindLabel } from '../../store/keybinds'

const PER_KIND = 6
const MAX_ACTIONS = 8

type Group = 'Go to' | 'Do' | 'Slash commands'

interface Action {
  id: string
  group: Group
  label: string
  detail?: string
  icon: ReactNode
  keywords?: string[]
  run: () => void
}

function useResults(query: string): { sections: LibrarySection[] | null; memory: MemorySearchHit[] } {
  const [sections, setSections] = useState<LibrarySection[] | null>(null)
  const [memory, setMemory] = useState<MemorySearchHit[]>([])
  const latest = useRef(0)
  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setSections(null)
      setMemory([])
      return
    }
    const n = ++latest.current
    const timer = setTimeout(() => {
      void engine('library.overview', { query: q, perKind: PER_KIND })
        .then((s) => {
          noteKindFamilies(s)
          if (n === latest.current) setSections(s.filter((x) => x.entries.length))
        })
        .catch(noteFailure('search', 'Could not search', () => n === latest.current && setSections([])))
      void engine('search.memory', { query: q })
        .then((res) => {
          if (n === latest.current) setMemory(res.memory.slice(0, 6))
        })
        .catch(noteFailure('search', 'Could not search semantic memory', () => n === latest.current && setMemory([])))
    }, 150)
    return () => clearTimeout(timer)
  }, [query])
  return { sections, memory }
}

function useActions(open: boolean): Action[] {
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const vault = useVault((s) => s.status)
  const workoutOn = useTools((s) => s.list.some((m) => m.id === 'workout' && m.state === 'on'))
  const tabViews = useViewsIn('tabs')
  const settingsViews = useViewsIn('settings')
  const commands = useCommands((s) => s.list)
  const loadCommands = useCommands((s) => s.load)

  useEffect(() => {
    if (open) void loadCommands(focusedConversation())
  }, [open, loadCommands])

  return useMemo(() => {
    const out: Action[] = [...tabViews, ...settingsViews]
      .filter((v) => v.id !== view)
      .map((v) => ({ id: `view:${v.id}`, group: 'Go to', label: v.label, icon: v.icon, keywords: ['open', 'go', 'view'], run: () => setView(v.id) }))
    out.push({
      id: 'new-chat',
      group: 'Do',
      label: 'New chat',
      icon: <MessageSquarePlus />,
      keywords: ['start', 'session', 'conversation'],
      run: () => {
        openChat(null)
      }
    })
    out.push({ id: 'new-page', group: 'Do', label: 'New page', icon: <FilePlus />, keywords: ['create', 'note', 'wiki'], run: () => askNewPage((id) => showPage(id)) })
    out.push({ id: 'new-folder', group: 'Do', label: 'New folder', icon: <FolderPlus />, keywords: ['create', 'pages', 'directory'], run: () => askNewFolder((id) => showPage(id)) })
    if (vault.configured && vault.unlocked)
      out.push({ id: 'lock', group: 'Do', label: 'Lock vault', icon: <Lock />, keywords: ['secure', 'hide', 'private'], run: () => void useVault.getState().lock().catch(failed('Could not lock')) })
    if (vault.configured && !vault.unlocked) out.push({ id: 'unlock', group: 'Do', label: 'Unlock vault', icon: <LockOpen />, keywords: ['passphrase', 'private'], run: () => useVault.getState().ask() })
    if (workoutOn) out.push({ id: 'workout', group: 'Do', label: 'Open Workout', icon: <Dumbbell />, keywords: ['exercise', 'training', 'gym', 'today'], run: openWorkout })
    for (const c of commands)
      out.push({
        id: `cmd:${c.name}`,
        group: 'Slash commands',
        label: `/${c.name}`,
        detail: c.summary,
        icon: <Terminal />,
        keywords: [c.name, c.summary],
        run: () => {
          setView('chat')
          fillComposer(`/${c.name} `)
        }
      })
    return out
  }, [tabViews, settingsViews, view, setView, vault.configured, vault.unlocked, workoutOn, commands])
}

function matching(actions: Action[], query: string): Action[] {
  const q = query.trim()
  if (!q) return actions
  return actions
    .map((a) => ({ a, score: defaultFilter(a.label, q, a.keywords) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, MAX_ACTIONS)
    .map((x) => x.a)
}

const GROUPS: Group[] = ['Go to', 'Do', 'Slash commands']

const groupClass = '[&_[cmdk-group-heading]]:flex [&_[cmdk-group-heading]]:items-center [&_[cmdk-group-heading]]:gap-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-0.5 [&_[cmdk-group-heading]]:pt-1.5 [&_[cmdk-group-heading]]:font-label [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.16em] [&_[cmdk-group-heading]]:text-accent-soft'
const itemClass = 'flex cursor-pointer items-center gap-2 border-l-2 border-l-transparent px-2.5 py-1 text-left data-[selected=true]:border-l-accent data-[selected=true]:bg-accent/[0.07] touch:py-2.5'

function useSearch(open: boolean) {
  const [query, setQuery] = useState('')
  const { sections, memory } = useResults(query)
  const actions = useActions(open)
  const shown = useMemo(() => matching(actions, query), [actions, query])
  return { query, setQuery, sections, memory, shown, searching: query.trim().length > 0 }
}

type SearchState = ReturnType<typeof useSearch>

function SearchList({ search, onDone, className }: { search: SearchState; onDone: (run: () => void) => void; className: string }) {
  const { query, sections, memory, shown, searching } = search
  const agents = useAgents((s) => s.list)
  const agentName = (id: string) => agents.find((a) => a.id === id)?.name ?? id
  return (
    <Command.List className={className}>
      {GROUPS.map((group) => {
        const items = shown.filter((a) => a.group === group)
        if (!items.length) return null
        return (
          <Command.Group key={group} heading={group} className={cn('pb-1', groupClass)}>
            {items.map((a) => (
              <Command.Item key={a.id} value={`action:${a.id}`} onSelect={() => onDone(a.run)} className={itemClass}>
                <span className="flex h-3.5 w-3.5 shrink-0 items-center text-dim [&>svg]:h-3.5 [&>svg]:w-3.5">{a.icon}</span>
                <span className="shrink-0 text-[13px] text-ink/90">{a.label}</span>
                {a.detail && <span className="min-w-0 truncate text-[11.5px] text-dim">{a.detail}</span>}
              </Command.Item>
            ))}
          </Command.Group>
        )
      })}
      {searching && sections === null && !memory.length && <div className="px-2.5 py-2 font-ui text-[11px] text-dim">Searching…</div>}
      {searching && sections !== null && !sections.length && !memory.length && !shown.length && <div className="px-2.5 py-2 text-[12.5px] text-dim">Nothing matches "{query.trim()}".</div>}
      {memory.length > 0 && (
        <Command.Group
          key="__rag_memory"
          className={cn('pb-1', groupClass)}
          heading={
            <>
              <Brain className="h-3 w-3" />
              Memory (RAG)
              <span className="font-normal text-faint">{memory.length}</span>
            </>
          }
        >
          {memory.map((hit, idx) => (
            <Command.Item
              key={`mem:${hit.agentId}:${hit.ref}:${idx}`}
              value={`mem:${hit.agentId}:${hit.ref}:${idx}`}
              onSelect={() => onDone(() => showInData({ kind: 'memory', id: hit.agentId }))}
              className={cn(itemClass, 'flex-col items-stretch gap-0.5')}
            >
              <div className="flex items-center gap-2">
                <span className="truncate text-[12.5px] font-medium text-ink/95">{agentName(hit.agentId)}</span>
                <span className="border border-line/50 px-1 py-px font-label text-[9px] caps-8 text-dim">{hit.source}</span>
                {typeof hit.similarity === 'number' && hit.similarity > 0 && (
                  <span className="ml-auto font-data text-[10px] text-accent">{Math.round(hit.similarity * 100)}%</span>
                )}
              </div>
              <span className="truncate text-[11.5px] text-dim">{hit.snippet}</span>
            </Command.Item>
          ))}
        </Command.Group>
      )}
      {(sections ?? []).map((section) => (
        <Command.Group
          key={section.kind}
          className={cn('pb-1', groupClass)}
          heading={
            <>
              <KindIcon name={section.icon} className="h-3 w-3" />
              {section.plural}
              {section.count > section.entries.length && <span className="font-normal text-faint">{section.count}</span>}
            </>
          }
        >
          {section.entries.map((hit) => (
            <Command.Item key={hit.id} value={`hit:${section.kind}/${hit.id}`} onSelect={() => onDone(() => openEntry(hit.kind, hit.id))} className={cn(itemClass, 'flex-col items-stretch gap-0')}>
              <span className="truncate text-[13px] text-ink/90">{hit.title}</span>
              {hitDetail(hit) && <span className="truncate text-[11.5px] text-dim">{hitDetail(hit)}</span>}
            </Command.Item>
          ))}
        </Command.Group>
      ))}
    </Command.List>
  )
}

function DesktopSearch() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const viewTarget = useActiveViewSearch()
  const scope = useViewSearchStore((s) => s.scope)
  const setScope = useViewSearchStore((s) => s.setScope)
  const toggleScope = useViewSearchStore((s) => s.toggleScope)
  const inContext = Boolean(viewTarget && scope === 'context')
  const search = useSearch(open && !inContext)
  const { query, setQuery } = search
  const searchShortcut = useKeybindLabel('app.search')

  const displayQuery = inContext ? viewTarget!.query : query

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (matchesKeybind('app.search', e)) {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const done = (run: () => void) => {
    setOpen(false)
    setQuery('')
    input.current?.blur()
    run()
  }

  const handleChange = (v: string) => {
    if (inContext && viewTarget) {
      if (v.startsWith('/')) {
        setScope('global')
        setQuery(v)
        setOpen(true)
        return
      }
      viewTarget.setQuery(v)
      setOpen(true)
      return
    }
    setQuery(v)
    setOpen(true)
  }

  const clearActive = () => {
    if (inContext && viewTarget) viewTarget.setQuery('')
    else setQuery('')
  }

  const wide = open || displayQuery.length > 0

  return (
    <Command ref={box} shouldFilter={false} loop vimBindings={false} label="Search and commands" className="relative flex min-w-0 shrink items-center px-2">
      <div className={open ? 'contents' : undefined}>
        <div
          title={
            inContext && viewTarget
              ? `Filtering ${viewTarget.label} (${searchShortcut}) · Press Tab for Global search`
              : `Search everything or run an action (${searchShortcut})${viewTarget ? ` · Press Tab to filter ${viewTarget.label}` : ''}`
          }
          onClick={() => input.current?.focus()}
          className={cn(
            'flex h-7 max-w-full cursor-text items-center gap-1.5 border px-2 transition-[width,border-color,background-color] duration-200',
            wide ? (viewTarget ? 'w-80 min-w-36' : 'w-64 min-w-28') : viewTarget ? 'w-44' : 'w-24',
            open ? 'border-accent/50 bg-accent/[0.04]' : 'border-line/40 hover:border-line'
          )}
        >
          {inContext ? (
            <Filter className={cn('h-3.5 w-3.5 shrink-0', open || displayQuery ? 'text-accent' : 'text-dim')} />
          ) : (
            <SearchIcon className={cn('h-3.5 w-3.5 shrink-0', open ? 'text-accent' : 'text-dim')} />
          )}
          {viewTarget && (
            <button
              type="button"
              tabIndex={-1}
              title={inContext ? `Filtering ${viewTarget.label} — click or press Tab for Global search` : `Global search — click or press Tab to filter ${viewTarget.label}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation()
                toggleScope()
                input.current?.focus()
                setOpen(true)
              }}
              className={cn(
                'inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-6 transition-colors cursor-pointer',
                inContext
                  ? 'border-accent/45 bg-accent/12 text-accent hover:border-accent'
                  : 'border-line/55 tone-well-40 text-dim hover:border-line hover:text-ink'
              )}
            >
              {inContext ? viewTarget.label : 'Global'}
            </button>
          )}
          <Command.Input
            ref={input}
            value={displayQuery}
            onValueChange={handleChange}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Tab' && viewTarget) {
                e.preventDefault()
                e.stopPropagation()
                toggleScope()
                setOpen(true)
                return
              }
              if (e.key !== 'Escape') return
              e.preventDefault()
              if (displayQuery) clearActive()
              else {
                setOpen(false)
                input.current?.blur()
              }
            }}
            placeholder={
              inContext && viewTarget
                ? wide
                  ? (viewTarget.placeholder ?? `Filter ${viewTarget.label.toLowerCase()}…`)
                  : 'Filter'
                : wide
                  ? 'Search or /command'
                  : 'Search'
            }
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent font-body text-[12.5px] text-ink outline-none placeholder:text-faint"
          />
          {inContext && viewTarget && displayQuery && viewTarget.count !== undefined && (
            <span className="shrink-0 font-data text-[10px] text-faint">
              {viewTarget.total !== undefined ? `${viewTarget.count}/${viewTarget.total}` : viewTarget.count}
            </span>
          )}
          {displayQuery && (
            <button
              type="button"
              tabIndex={-1}
              title="Clear"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation()
                clearActive()
              }}
              className="shrink-0 text-faint hover:text-ink cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          {wide && !open && !displayQuery && <span className="shrink-0 font-mono text-[9.5px] tracking-widest text-faint">CTRL K</span>}
        </div>
        {open && inContext && viewTarget && (
          <div className="absolute bottom-full left-2 z-50 mb-2 flex w-[24rem] items-center justify-between gap-2 border border-line tone-bg-95 px-2.5 py-1.5 shadow-[0_0_24px_color-mix(in_srgb,var(--color-shade)_60%,transparent)] backdrop-blur-[var(--panel-blur)]">
            <span className="flex items-center gap-1.5 text-[11.5px] text-dim">
              <Filter className="h-3 w-3 text-accent" />
              <span>
                Filtering <strong className="text-ink">{viewTarget.label}</strong>
                {viewTarget.count !== undefined && viewTarget.total !== undefined ? ` (${viewTarget.count} of ${viewTarget.total})` : ''}
              </span>
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setScope('global')
                if (viewTarget.query && !query) setQuery(viewTarget.query)
                input.current?.focus()
              }}
              className="inline-flex shrink-0 items-center gap-1 border border-line/60 px-1.5 py-0.5 font-label text-[9.5px] caps-6 text-dim hover:border-accent hover:text-accent cursor-pointer"
            >
              <Globe className="h-2.5 w-2.5" />
              Global (Tab)
            </button>
          </div>
        )}
        {open && !inContext && (
          <div className="absolute bottom-full left-2 z-50 mb-2 flex max-h-[60vh] w-[34rem] flex-col overflow-hidden border border-line tone-bg-95 shadow-[0_0_24px_color-mix(in_srgb,var(--color-shade)_60%,transparent)] backdrop-blur-[var(--panel-blur)]">
            {viewTarget && (
              <div className="flex shrink-0 items-center justify-between border-b border-line/45 px-2.5 py-1 text-[11px]">
                <span className="flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-12 text-accent-soft">
                  <Globe className="h-3 w-3" />
                  Global search &amp; commands
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setScope('context')
                    if (query && !viewTarget.query && !query.startsWith('/')) viewTarget.setQuery(query)
                    input.current?.focus()
                  }}
                  className="inline-flex items-center gap-1 border border-line/60 px-1.5 py-0.5 font-label text-[9.5px] caps-6 text-dim hover:border-accent hover:text-accent cursor-pointer"
                >
                  <Filter className="h-2.5 w-2.5" />
                  Filter {viewTarget.label} (Tab)
                </button>
              </div>
            )}
            <SearchList search={search} onDone={done} className="min-h-0 flex-1 overflow-y-auto p-1" />
          </div>
        )}
      </div>
    </Command>
  )
}

function SheetSearch() {
  const sheet = useSheet('search')
  const viewTarget = useActiveViewSearch()
  const scope = useViewSearchStore((s) => s.scope)
  const setScope = useViewSearchStore((s) => s.setScope)
  const inContext = Boolean(viewTarget && scope === 'context')
  const search = useSearch(sheet.open && !inContext)
  const { query, setQuery } = search
  const input = useRef<HTMLInputElement>(null)

  const displayQuery = inContext ? viewTarget!.query : query

  useEffect(() => {
    if (sheet.open) input.current?.focus()
  }, [sheet.open])

  const done = (run: () => void) => {
    sheet.close()
    setQuery('')
    run()
  }

  return (
    <>
      <NavButton label="Search and commands" active={sheet.open} onClick={sheet.toggle}>
        <SearchIcon />
      </NavButton>
      <Sheet open={sheet.open} onClose={sheet.close} title="Search" bodyClassName="flex flex-col overflow-hidden">
        <Command shouldFilter={false} loop vimBindings={false} label="Search and commands" className="flex min-h-0 flex-1 flex-col">
          {viewTarget && (
            <div className="flex shrink-0 items-center gap-1.5 border-b border-line/45 px-3 py-2">
              <button
                type="button"
                onClick={() => setScope('context')}
                className={cn(
                  'inline-flex items-center gap-1.5 border px-2.5 py-1 font-label text-[10px] font-bold caps-8 cursor-pointer',
                  inContext ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 text-dim'
                )}
              >
                <Filter className="h-3 w-3" />
                Filter {viewTarget.label}
              </button>
              <button
                type="button"
                onClick={() => setScope('global')}
                className={cn(
                  'inline-flex items-center gap-1.5 border px-2.5 py-1 font-label text-[10px] font-bold caps-8 cursor-pointer',
                  !inContext ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 text-dim'
                )}
              >
                <Globe className="h-3 w-3" />
                Global
              </button>
            </div>
          )}
          <div onClick={() => input.current?.focus()} className="flex h-12 shrink-0 cursor-text items-center gap-2.5 border-b border-line/50 px-3">
            <SearchIcon className="h-4 w-4 shrink-0 text-accent" />
            <Command.Input
              ref={input}
              value={displayQuery}
              onValueChange={(v) => (inContext && viewTarget ? viewTarget.setQuery(v) : setQuery(v))}
              placeholder={inContext && viewTarget ? (viewTarget.placeholder ?? `Filter ${viewTarget.label.toLowerCase()}…`) : 'Search or type a command'}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent font-body text-[15px] text-ink outline-none placeholder:text-faint"
            />
            {displayQuery && (
              <button
                type="button"
                aria-label="Clear"
                onClick={() => (inContext && viewTarget ? viewTarget.setQuery('') : setQuery(''))}
                className="flex h-10 w-10 shrink-0 items-center justify-center text-dim hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {inContext && viewTarget ? (
            <div className="p-3 text-[12.5px] text-dim">
              Filtering <strong className="text-ink">{viewTarget.label}</strong>
              {viewTarget.count !== undefined && viewTarget.total !== undefined ? ` — showing ${viewTarget.count} of ${viewTarget.total}.` : '.'} Close this sheet to browse the filtered view.
            </div>
          ) : (
            <SearchList search={search} onDone={done} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1" />
          )}
        </Command>
      </Sheet>
    </>
  )
}

export function AppSearch() {
  return useHasForm() ? <SheetSearch /> : <DesktopSearch />
}
