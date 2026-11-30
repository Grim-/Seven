import { useState, useEffect, useMemo, useRef } from 'react'
import { BookOpen, ChevronUp, CornerDownLeft, Maximize2, Minus } from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import { useDialogue, type NarrationLogEntry } from '../dialogue/dialogueStore'
import { sendParleyToChat } from '../parleyBridge'
import { useSessions } from '../../../store/sessions'
import { Markdown } from '../../chat/Markdown'
import { cn } from '../../../lib/cn'

export interface AgentNarrationStreamProps {
  sessionId?: string | null
  worldId?: string | null
  saveId?: string | null
  playerSheet?: string | null
  playerName?: string
  placeKey?: string | null
  className?: string
  compact?: boolean
}

function assistantTextOf(m: ChatMessage): string {
  return m.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim()
}

export function AgentNarrationStream({
  sessionId = null,
  worldId = null,
  saveId = null,
  playerSheet = null,
  playerName = 'Player',
  placeKey = null,
  className,
  compact = false
}: AgentNarrationStreamProps) {
  const narrationLog = useDialogue((s) => s.narrationLog)
  const openConversation = useDialogue((s) => s.openConversation)
  const say = useDialogue((s) => s.say)
  const addPlayerChat = useDialogue((s) => s.addPlayerChat)
  const sessionMessages = useSessions((s) => (sessionId ? s.messages[sessionId] : undefined))
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))

  const [hidden, setHidden] = useState(false)
  const [quickAction, setQuickAction] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  const dmEntries = useMemo<NarrationLogEntry[]>(() => {
    if (sessionMessages && sessionMessages.length > 0) {
      const fromChat = sessionMessages
        .filter((m) => m.role === 'assistant')
        .map((m) => ({
          id: m.id,
          speaker: 'Narration',
          text: assistantTextOf(m),
          kind: 'dm' as const,
          at: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }))
        .filter((e) => e.text.length > 0)
      if (fromChat.length > 0) return fromChat
    }
    return narrationLog.filter((e) => e.kind === 'dm' || e.kind === 'check')
  }, [sessionMessages, narrationLog])

  const recentEntries = dmEntries.slice(-6)
  const latestEntry = recentEntries[recentEntries.length - 1]

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [latestEntry?.id, latestEntry?.text.length, sessionRunning, hidden])

  const sendQuick = () => {
    const trimmed = quickAction.trim()
    if (!trimmed) return
    if (playerSheet) say(playerSheet, playerName, trimmed)
    else addPlayerChat(playerName, trimmed, 'pc')
    sendParleyToChat({
      npcSheet: null,
      npcName: 'Narrator',
      worldId,
      saveId,
      playerSheet,
      playerName,
      placeKey,
      said: trimmed
    })
    setQuickAction('')
  }

  // Collapsed bottom-right tab (stays completely out of the way of the map & Action Bar)
  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        title="Show narration"
        className={cn(
          'pointer-events-auto flex h-8 items-center gap-1.5 border border-line-strong/80 tone-panel-95 px-3 font-ui text-[10.5px] font-semibold text-accent hover:border-accent transition-colors shadow-xl backdrop-blur-[calc(var(--panel-blur)*1.5)] cursor-pointer select-none',
          className
        )}
      >
        <BookOpen className={cn('h-3.5 w-3.5', sessionRunning && 'animate-pulse')} />
        <span>Narration</span>
        {dmEntries.length > 0 && <span className="text-faint">({dmEntries.length})</span>}
        <ChevronUp className="h-3 w-3 text-dim" />
      </button>
    )
  }

  return (
    <div
      className={cn(
        'pointer-events-auto flex flex-col border border-line-strong/80 tone-panel-95 font-ui shadow-[0_14px_34px_color-mix(in_srgb,var(--color-shade)_85%,transparent)] backdrop-blur-[calc(var(--panel-blur)*1.5)]',
        compact ? 'w-full max-h-56' : 'w-[min(340px,calc(100vw-48px))] max-h-[360px]',
        className
      )}
    >
      {/* CLEAN DIEGETIC HEADER */}
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-line/40 tone-surface-70 px-3 text-[10px] select-none">
        <div className="flex items-center gap-1.5 truncate">
          <BookOpen className={cn('h-3 w-3 text-accent', sessionRunning && 'animate-pulse')} />
          <span className="font-label text-[10px] font-bold caps-8 text-accent">
            {sessionRunning ? 'Narrating…' : 'Narration'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openConversation()}
            title="Expand inside Play View"
            className="flex items-center gap-1 border border-line/50 tone-well-60 px-1.5 py-0.5 text-[9px] text-tint-cyan hover:border-tint-cyan transition-colors cursor-pointer"
          >
            <Maximize2 className="h-2.5 w-2.5" />
            <span>Expand</span>
          </button>

          <button
            type="button"
            onClick={() => setHidden(true)}
            title="Hide narration"
            className="flex h-5 w-5 items-center justify-center border border-line/50 tone-well-60 text-faint hover:border-line hover:text-ink transition-colors cursor-pointer"
          >
            <Minus className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* READABLE MULTI-PARAGRAPH PROSE */}
      <div
        ref={scrollRef}
        className="flex min-h-[72px] flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-2.5 font-body text-[12.5px] leading-[1.6] text-ink select-text"
      >
        {recentEntries.length === 0 ? (
          <div className={cn('text-[12px] text-faint', sessionRunning && 'animate-pulse')}>
            {sessionRunning ? 'Setting the scene…' : 'Narration appears here as the scene unfolds.'}
          </div>
        ) : (
          recentEntries.map((entry, idx) => {
            const isLatest = idx === recentEntries.length - 1
            return (
              <div
                key={entry.id}
                className={cn(
                  isLatest
                    ? 'border-l-2 border-accent/70 pl-2.5 text-ink'
                    : 'text-dim/90 text-[12px]'
                )}
              >
                <Markdown
                  text={entry.text}
                  className={cn(
                    'font-body leading-[1.6] antialiased',
                    isLatest ? 'text-[12.5px] text-ink' : 'text-[12px] text-dim'
                  )}
                />
              </div>
            )
          })
        )}
      </div>

      {/* SLIM DIEGETIC WORLD ACTION INPUT */}
      {!compact && (
        <div className="flex shrink-0 items-center gap-1.5 border-t border-line/40 tone-well-90 px-2.5 py-1.5">
          <input
            type="text"
            value={quickAction}
            onChange={(e) => setQuickAction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                sendQuick()
              }
            }}
            placeholder="Act or narrate in world…"
            className="h-6 flex-1 bg-transparent font-body text-[12px] text-ink placeholder:text-faint outline-none"
          />
          <button
            type="button"
            onClick={sendQuick}
            disabled={!quickAction.trim()}
            title="Send action"
            className="flex h-6 items-center justify-center border border-accent/50 bg-accent/10 px-1.5 text-accent hover:bg-accent/20 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <CornerDownLeft className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  )
}
