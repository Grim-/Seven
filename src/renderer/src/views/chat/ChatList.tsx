import { useMemo, useRef, useState } from 'react'
import { Film, LayoutGrid, Lock, MapPin, MessageSquare, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { isGameplayScene } from '@shared/almanac'
import type { ChatMessage, SessionMeta } from '@shared/types'
import { Button, Panel, SearchBox, DecodeText, VirtualList, askText, confirmDelete, openMenu, type MenuItem } from '../../components/ui'
import { SearchResults } from '../../components/chat/SearchResults'
import { AgentAvatar } from '../../components/agents/look'
import { useSessions } from '../../store/sessions'
import { useAgents } from '../../store/agents'
import { useChatStoryboards } from '../../store/chatStoryboards'
import { useVault } from '../../store/vault'
import { useLocked } from '../../components/vault/Vault'
import { toast } from '../../store/toasts'
import { cn } from '../../lib/cn'
import { formatRelative } from '../../lib/format'
import { failed } from '../../lib/notify'
import { IncognitoMark } from '../../components/chat/IncognitoMark'
import { entryMenuAt } from '../data/entryMenu'

function renameChat(id: string, title: string): void {
  askText('Rename chat', 'Name', title, (next) => useSessions.getState().rename(id, next.trim() || title).catch(failed('Rename failed')))
}

function chatPreviewOf(msgs: ChatMessage[] | undefined): { count: number; snippet: string | null } {
  if (!msgs || msgs.length === 0) return { count: 0, snippet: null }
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    const raw = m.parts
      .map((p) => (p.type === 'text' ? p.text : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (raw) {
      return {
        count: msgs.length,
        snippet: m.role === 'user' ? `You: ${raw}` : raw
      }
    }
  }
  return { count: msgs.length, snippet: null }
}

function placeLabelOf(s: SessionMeta): string | null {
  const where = s.scene?.where?.trim()
  if (where) return where
  const ref = s.scene?.stagePlaceRef?.trim()
  if (!ref) return null
  const tail = ref.split(':').pop()?.trim() ?? ref
  return tail.replace(/[-_]+/g, ' ')
}

export function ChatList({
  selected,
  onHome,
  onOpen,
  onNew,
  onDeleted
}: {
  selected: string | null
  onHome?: () => void
  onOpen: (id: string) => void
  onNew: (agentId?: string) => void
  onDeleted: (id: string) => void
}) {
  const allSessions = useSessions((s) => s.list)
  const list = useMemo(() => allSessions.filter((s) => !isGameplayScene(s.scene)), [allSessions])
  const messagesBySession = useSessions((s) => s.messages)
  const usageBySession = useSessions((s) => s.usage)
  const running = useSessions((s) => s.running)
  const pendingUi = useSessions((s) => s.pendingUi)
  const agents = useAgents((s) => s.list)
  const locked = useLocked()
  const askUnlock = useVault((st) => st.ask)
  const [query, setQuery] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const waiting = useMemo(() => new Set(Object.values(pendingUi)), [pendingUi])

  const remove = (id: string, title: string) =>
    confirmDelete(
      'Delete chat',
      `Delete "${title}"? This removes the chat and its history from disk.`,
      () => useSessions.getState().remove(id),
      () => onDeleted(id)
    )

  const removeAll = () => {
    if (list.length === 0) return
    const ids = list.map((s) => s.id)
    const count = ids.length
    confirmDelete(
      `Delete all ${count} chat${count === 1 ? '' : 's'}?`,
      `This permanently removes all ${count} chat${count === 1 ? '' : 's'} and their history from disk. Play sessions are kept.`,
      async () => {
        const deleted = await useSessions.getState().removeMany(ids)
        if (selected && ids.includes(selected)) onDeleted(selected)
        toast.info('Chats deleted', `Removed ${deleted} chat${deleted === 1 ? '' : 's'}`)
      },
      undefined,
      'Delete all'
    )
  }

  const listMenuItems = (): MenuItem[] => [
    ...(onHome ? [{ label: 'All chats (Home)', icon: <LayoutGrid className="text-accent" />, onSelect: onHome }] : []),
    { label: 'New chat', icon: <Plus />, onSelect: () => onNew() },
    { label: 'Chat Storyboards…', icon: <Film className="text-accent" />, onSelect: () => useChatStoryboards.getState().setPickerOpen(true) },
    { label: '', separator: true },
    {
      label: list.length ? `Delete all chats (${list.length})…` : 'Delete all chats',
      icon: <Trash2 />,
      danger: true,
      disabled: list.length === 0,
      onSelect: removeAll
    }
  ]

  return (
    <Panel
      surface="chat-list"
      className="h-full w-full"
      title={
        onHome ? (
          <button
            type="button"
            onClick={onHome}
            title="Show all chats (landing page)"
            className={cn(
              'group inline-flex cursor-pointer items-center gap-1.5 border px-1.5 py-0.5 text-left transition-colors',
              selected === null
                ? 'border-accent/65 bg-accent/12 text-accent'
                : 'border-line/60 tone-well-40 text-ink hover:border-accent hover:bg-accent/10 hover:text-accent'
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>Chats</span>
            {list.length > 0 && <span className="font-data text-[11px] font-normal text-dim group-hover:text-accent/80">{list.length}</span>}
          </button>
        ) : (
          'Chats'
        )
      }
      meta={!onHome && list.length > 0 ? String(list.length) : undefined}
      actions={
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" variant="badge" icon={<Plus />} onClick={() => onNew()} title="Start a new chat">
            New
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="w-7 px-0"
            icon={<MoreHorizontal className="h-3.5 w-3.5" />}
            title="Chat list actions (All chats, Storyboards, Delete all chats)"
            onClick={(e) => openMenu(e, 'Chats', listMenuItems())}
          />
        </div>
      }
      bodyClassName="flex flex-col gap-2 overflow-hidden p-2"
    >
      <SearchBox value={query} onChange={setQuery} placeholder="Search chats and memory" />
      {locked && (
        <button onClick={askUnlock} className="flex items-center gap-2 border border-line/60 tone-well-30 px-2.5 py-2 text-left text-[12px] text-dim hover:border-accent hover:text-ink">
          <Lock className="h-3.5 w-3.5 shrink-0 text-accent" />
          Older chats are in the vault. Unlock to see them.
        </button>
      )}
      {query.trim() ? (
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          <SearchResults query={query} onOpenChat={onOpen} />
        </div>
      ) : (
        <div
          ref={scroller}
          onContextMenu={(e) => {
            if ((e.target as HTMLElement).closest('[data-chat-row]')) return
            openMenu(e, 'Chats', listMenuItems())
          }}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {list.length === 0 && !locked ? (
            <div className="p-4 text-center font-label text-[11px] caps-18 text-faint">[No chats yet]</div>
          ) : (
            <VirtualList count={list.length} scroller={scroller} estimate={68} overscan={10} keyOf={(i) => list[i].id} rowClassName={(i) => (i < list.length - 1 ? 'pb-1' : undefined)}>
              {(i) => {
                const s = list[i]
                const agent = agents.find((a) => a.id === s.agentId)
                const preview = chatPreviewOf(messagesBySession[s.id])
                const usage = usageBySession[s.id]
                const ctxPct = usage && usage.size > 0 ? Math.min(100, Math.round((usage.used / usage.size) * 100)) : null
                const placeLabel = placeLabelOf(s)
                const isWaiting = waiting.has(s.id)
                const isRunning = Boolean(running[s.id])
                const detailLine = preview.snippet ?? (s.probe ? `Probe: ${s.probe.subject}` : null)
                const showFooterRow = Boolean(detailLine || placeLabel || preview.count > 0)
                return (
                  <div
                    data-chat-row
                    onClick={() => onOpen(s.id)}
                    onContextMenu={(e) =>
                      entryMenuAt(e, 'chat', s.id, s.title, [
                        { label: 'Open', icon: <MessageSquare />, onSelect: () => onOpen(s.id) },
                        { label: `New chat with ${agent?.name ?? 'this agent'}`, icon: <Plus />, onSelect: () => onNew(s.agentId) },
                        { label: 'Rename', icon: <Pencil />, onSelect: () => renameChat(s.id, s.title) },
                        { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => remove(s.id, s.title) }
                      ])
                    }
                    className={cn(
                      'group relative flex cursor-pointer items-start gap-2 border px-2 py-1.5 transition-colors',
                      s.id === selected ? 'border-accent/70 border-l-2 border-l-accent bg-accent/10' : 'border-transparent hover:border-line hover:bg-ink/[0.03]'
                    )}
                  >
                    <AgentAvatar agent={agent} size={28} sessionId={s.id} className="mt-0.5 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex min-w-0 items-baseline justify-between gap-1.5">
                        <DecodeText className="min-w-0 flex-1 truncate text-[12.5px] font-medium leading-tight text-ink group-hover:pr-11" text={s.title} onMount={false} />
                        <span className="shrink-0 font-ui text-[10px] text-faint group-hover:opacity-0">{formatRelative(s.updatedAt)}</span>
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 font-ui text-[10.5px] text-dim">
                        <span className="min-w-0 truncate text-secondary/85">{agent?.name ?? 'Agent'}</span>
                        {s.dmMode && <span className="shrink-0 font-label text-[9.5px] font-semibold caps-8 text-accent">DM</span>}
                        {s.incognito && <IncognitoMark className="shrink-0 py-0" />}
                        {isWaiting ? (
                          <span className="ml-auto shrink-0 animate-pulse font-bold text-accent">? needs you</span>
                        ) : isRunning ? (
                          <span className="ml-auto shrink-0 animate-pulse font-label text-[9.5px] caps-8 text-secondary-ink">Writing…</span>
                        ) : ctxPct !== null ? (
                          <span
                            className={cn('ml-auto shrink-0 font-data text-[10px]', ctxPct >= 85 ? 'text-alert' : ctxPct >= 65 ? 'text-accent' : 'text-faint')}
                            title={usage ? `Context: ${usage.used.toLocaleString()} / ${usage.size.toLocaleString()} tokens (${ctxPct}%)` : undefined}
                          >
                            {ctxPct}% ctx
                          </span>
                        ) : null}
                      </span>
                      {showFooterRow && (
                        <span className="flex min-w-0 items-center gap-1.5 font-ui text-[10.5px] leading-tight text-dim/80">
                          {detailLine ? (
                            <span className="min-w-0 flex-1 truncate">{detailLine}</span>
                          ) : placeLabel ? (
                            <span className="flex min-w-0 flex-1 items-center gap-1 truncate">
                              <MapPin className="h-2.5 w-2.5 shrink-0 text-accent/80" />
                              <span className="truncate">{placeLabel}</span>
                            </span>
                          ) : null}
                          {detailLine && placeLabel && (
                            <span className="flex max-w-[40%] shrink-0 items-center gap-0.5 truncate text-[10px] text-faint" title={placeLabel}>
                              <MapPin className="h-2.5 w-2.5 shrink-0 text-accent/70" />
                              <span className="truncate">{placeLabel}</span>
                            </span>
                          )}
                          {preview.count > 0 && (
                            <span className="shrink-0 font-data text-[10px] text-faint" title={`${preview.count} message${preview.count === 1 ? '' : 's'}`}>
                              {preview.count}m
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <span className="absolute right-1.5 top-1.5 hidden items-center gap-0.5 border border-line/50 tone-panel-90 p-0.5 group-hover:flex">
                      <button
                        type="button"
                        title="Rename chat"
                        className="p-0.5 text-dim hover:text-accent cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation()
                          renameChat(s.id, s.title)
                        }}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete chat"
                        className="p-0.5 text-dim hover:text-alert cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation()
                          remove(s.id, s.title)
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  </div>
                )
              }}
            </VirtualList>
          )}
        </div>
      )}
    </Panel>
  )
}
