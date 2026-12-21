import { useMemo, useState } from 'react'
import { Film, Lock, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { isGameplayScene } from '@shared/almanac'
import { AgentAvatar } from '../../components/agents/look'
import { IncognitoMark } from '../../components/chat/IncognitoMark'
import { Button, SearchBox, askText, confirmDelete } from '../../components/ui'
import { useLocked } from '../../components/vault/Vault'
import type { Conversation } from '../../lib/conversation'
import { formatRelative } from '../../lib/format'
import { failed } from '../../lib/notify'
import { useAgents } from '../../store/agents'
import { useChatStoryboards } from '../../store/chatStoryboards'
import { useSessions } from '../../store/sessions'
import { useVault } from '../../store/vault'
import { entryMenuAt } from '../data/entryMenu'

function renameChat(id: string, title: string): void {
  askText('Rename chat', 'Name', title, (next) => useSessions.getState().rename(id, next.trim() || title).catch(failed('Rename failed')))
}

/**
 * Landing page shown in the main chat pane when no chat is currently open.
 * Lets the user pick an existing chat or start a real, configured chat with any agent.
 */
export function ChatHome({ conv }: { conv: Conversation }) {
  const allSessions = useSessions((s) => s.list)
  const running = useSessions((s) => s.running)
  const pendingUi = useSessions((s) => s.pendingUi)
  const agents = useAgents((s) => s.list)
  const locked = useLocked()
  const askUnlock = useVault((s) => s.ask)
  const [search, setSearch] = useState('')

  const waiting = useMemo(() => new Set(Object.values(pendingUi)), [pendingUi])
  const agentById = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents])

  const chats = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allSessions.filter((s) => {
      if (isGameplayScene(s.scene)) return false
      if (!q) return true
      const agentName = agentById.get(s.agentId)?.name ?? ''
      return s.title.toLowerCase().includes(q) || agentName.toLowerCase().includes(q)
    })
  }, [allSessions, agentById, search])

  const startNew = (agentId?: string) => {
    void useSessions.getState().startNew(conv, agentId)
  }

  const remove = (id: string, title: string) =>
    confirmDelete(
      'Delete chat',
      `Delete "${title}"? This removes the chat and its history from disk.`,
      () => useSessions.getState().remove(id)
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-5 font-ui">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        {/* Start a New Chat */}
        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[10px] font-bold caps-14 text-accent">Start a New Chat</span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                icon={<Film className="text-accent" />}
                onClick={() => useChatStoryboards.getState().setPickerOpen(true)}
              >
                Storyboards
              </Button>
              <Button size="sm" variant="primary" icon={<Plus />} onClick={() => startNew()}>
                New Chat
              </Button>
            </div>
          </div>

          {agents.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {agents.slice(0, 8).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => startNew(a.id)}
                  title={`Start a new chat with ${a.name}`}
                  className="group flex cursor-pointer items-center gap-2 border border-line/60 tone-panel-70 px-2.5 py-1.5 text-left transition-colors hover:border-accent hover:bg-accent/10"
                >
                  <AgentAvatar agent={a} size={24} />
                  <span className="max-w-[140px] truncate text-[12px] font-semibold text-ink group-hover:text-accent">{a.name}</span>
                  <Plus className="h-3 w-3 shrink-0 text-faint group-hover:text-accent" />
                </button>
              ))}
            </div>
          )}
        </section>

        {locked && (
          <button
            type="button"
            onClick={askUnlock}
            className="flex cursor-pointer items-center gap-2.5 border border-line/60 tone-well-40 px-3 py-2.5 text-left text-[12px] text-dim hover:border-accent hover:text-ink"
          >
            <Lock className="h-4 w-4 shrink-0 text-accent" />
            <span>Older chats are in the vault. Click to unlock and view them.</span>
          </button>
        )}

        {/* Recent / All Chats Grid */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[10px] font-bold caps-14 text-dim">
              Chats ({chats.length})
            </span>
            {allSessions.length > 0 && (
              <div className="w-64 max-w-full">
                <SearchBox value={search} onChange={setSearch} placeholder="Filter chats or agents…" />
              </div>
            )}
          </div>

          {chats.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 border border-dashed border-line/60 tone-well-30 px-6 py-12 text-center">
              <MessageSquare className="h-7 w-7 text-faint" />
              <div className="font-display text-[14px] font-bold text-ink">
                {search.trim() ? 'No matching chats' : 'No chats yet'}
              </div>
              <p className="max-w-sm text-[12px] text-dim">
                {search.trim()
                  ? 'Try a different search term or clear the filter.'
                  : 'Pick an agent above or click New Chat to start a conversation.'}
              </p>
              {!search.trim() && (
                <Button size="sm" variant="primary" icon={<Plus />} onClick={() => startNew()}>
                  Start New Chat
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2.5">
              {chats.map((s) => {
                const agent = agentById.get(s.agentId)
                const isWaiting = waiting.has(s.id)
                const isRunning = Boolean(running[s.id])
                return (
                  <div
                    key={s.id}
                    onClick={() => conv.go(s.id)}
                    onContextMenu={(e) =>
                      entryMenuAt(e, 'chat', s.id, s.title, [
                        { label: 'Open', icon: <MessageSquare />, onSelect: () => conv.go(s.id) },
                        { label: `New chat with ${agent?.name ?? 'this agent'}`, icon: <Plus />, onSelect: () => startNew(s.agentId) },
                        { label: 'Rename', icon: <Pencil />, onSelect: () => renameChat(s.id, s.title) },
                        { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => remove(s.id, s.title) }
                      ])
                    }
                    className="group relative flex cursor-pointer items-center gap-3 border border-line/55 tone-panel-70 p-3 transition-colors hover:border-accent/80 hover:bg-accent/[0.06]"
                  >
                    <AgentAvatar agent={agent} size={36} sessionId={s.id} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-display text-[13px] font-bold text-ink group-hover:pr-12 group-hover:text-accent">
                        {s.title}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-dim">
                        <span className="min-w-0 truncate text-secondary/85">{agent?.name ?? 'Agent'}</span>
                        {s.incognito && <IncognitoMark className="shrink-0 py-0" />}
                        <span className="shrink-0 text-faint">·</span>
                        <span className="shrink-0">{formatRelative(s.updatedAt)}</span>
                        {isWaiting ? (
                          <span className="shrink-0 animate-pulse font-bold text-accent">? needs you</span>
                        ) : (
                          isRunning && <span className="h-1.5 w-1.5 shrink-0 animate-pulse bg-secondary-ink" />
                        )}
                      </span>
                    </div>
                    <span className="absolute right-2 top-2 hidden items-center gap-0.5 border border-line/50 tone-panel-90 p-0.5 group-hover:flex">
                      <button
                        type="button"
                        title="Rename chat"
                        className="cursor-pointer p-1 text-dim hover:text-accent"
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
                        className="cursor-pointer p-1 text-dim hover:text-alert"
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
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
