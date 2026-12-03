import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Feather, X } from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import { useDialogue, type NarrationLogEntry } from '../dialogue/dialogueStore'
import { useSessions } from '../../../store/sessions'
import { Markdown } from '../../chat/Markdown'
import { cn } from '../../../lib/cn'

export const STAGE_DIRECTION_SPEAKER = '__director__'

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

/**
 * Frameless Top-Screen Storybook / Comic Narration Vignette.
 * Zero boxes, zero borders, zero input bar — displays live DM prose smoothly over a soft
 * top-edge vignette, expands smoothly when reading longer passages, and routes player
 * Stage Direction straight into the Play Dialogue Stage's permanent Director channel.
 */
export function AgentNarrationStream({
  sessionId = null,
  className,
  compact = false
}: AgentNarrationStreamProps) {
  const narrationLog = useDialogue((s) => s.narrationLog)
  const openConversation = useDialogue((s) => s.openConversation)
  const sessionMessages = useSessions((s) => (sessionId ? s.messages[sessionId] : undefined))
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))

  const [expanded, setExpanded] = useState(false)
  const [dismissedId, setDismissedId] = useState<string | null>(null)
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

  const recentEntries = dmEntries.slice(-5)
  const latestEntry = recentEntries[recentEntries.length - 1] ?? null

  // Automatically wake vignette when a brand-new beat streams in
  useEffect(() => {
    if (latestEntry && latestEntry.id !== dismissedId) {
      // Keep visible when new content arrives
    }
  }, [latestEntry?.id, dismissedId])

  useEffect(() => {
    if (!expanded) return
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [expanded, latestEntry?.id, latestEntry?.text.length])

  // Compact inline fallback (e.g. BattleView if ever used inline)
  if (compact) {
    if (!latestEntry && !sessionRunning) return null
    return (
      <div className={cn('pointer-events-auto w-full px-4 py-2 font-body text-[13px] leading-relaxed text-ink', className)}>
        {latestEntry ? <Markdown text={latestEntry.text} /> : <span className="italic text-dim animate-pulse">Unfolding…</span>}
      </div>
    )
  }

  // Nothing narrated yet -> stay completely out of the way (zero dead placeholder boxes!)
  if (!latestEntry && !sessionRunning) return null

  // Dismissed -> whisper-quiet top-center reopen tab
  if (latestEntry && dismissedId === latestEntry.id && !sessionRunning) {
    return (
      <div className={cn('pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center', className)}>
        <button
          type="button"
          onClick={() => setDismissedId(null)}
          title="Reveal latest narration"
          className="pointer-events-auto inline-flex items-center gap-1.5 bg-bg/55 px-3 py-1 font-display text-[11px] italic text-dim backdrop-blur-sm transition-colors hover:text-accent cursor-pointer"
        >
          <Feather className="h-3 w-3 text-accent/80" />
          <span>Show Narration</span>
        </button>
      </div>
    )
  }

  const isLong = Boolean(latestEntry && latestEntry.text.length > 220)

  return (
    <div
      data-canvas-ui
      className={cn(
        'pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center px-6 pt-3 pb-10 transition-all duration-300 ease-out',
        className
      )}
      style={{
        background: expanded
          ? 'linear-gradient(to bottom, color-mix(in srgb, var(--color-bg) 94%, transparent) 0%, color-mix(in srgb, var(--color-bg) 82%, transparent) 78%, transparent 100%)'
          : 'linear-gradient(to bottom, color-mix(in srgb, var(--color-bg) 86%, transparent) 0%, color-mix(in srgb, var(--color-bg) 52%, transparent) 66%, transparent 100%)'
      }}
    >
      <div className="group pointer-events-auto flex w-full max-w-[68ch] flex-col items-center">
        {/* FRAMELESS STORYBOOK PROSE — SMOOTHLY EXPANDS ON DEMAND */}
        <div
          ref={scrollRef}
          onClick={() => isLong && setExpanded((v) => !v)}
          className={cn(
            'w-full overflow-y-auto text-center font-body text-[14.5px] leading-[1.7] text-ink drop-shadow-[0_2px_10px_color-mix(in_srgb,var(--color-shade)_98%,transparent)] transition-all duration-300 ease-out select-text',
            expanded ? 'max-h-[46vh] text-left space-y-3 pr-1' : 'max-h-[5.4em] overflow-hidden',
            isLong && !expanded && 'cursor-pointer'
          )}
        >
          {expanded ? (
            recentEntries.map((entry, idx) => (
              <div
                key={entry.id}
                className={cn(idx === recentEntries.length - 1 ? 'text-ink' : 'text-dim/80 text-[13.5px]')}
              >
                <Markdown text={entry.text} className="font-body leading-[1.7]" />
              </div>
            ))
          ) : latestEntry ? (
            <Markdown
              text={latestEntry.text}
              className="line-clamp-3 font-body text-[14.5px] leading-[1.68] text-ink"
            />
          ) : (
            <span className="italic text-dim animate-pulse">The scene unfolds…</span>
          )}
        </div>

        {/* WHISPER-QUIET CONTROLS ON HOVER OR WHEN EXPANDED */}
        <div
          className={cn(
            'mt-1.5 flex items-center gap-3 text-[10.5px] text-dim transition-opacity duration-200 select-none',
            expanded || isLong ? 'opacity-85 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
          )}
        >
          {(isLong || recentEntries.length > 1) && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 font-display italic text-dim hover:text-accent transition-colors cursor-pointer"
            >
              {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              <span>{expanded ? 'Tuck Away' : 'Read Full'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')}
            className="inline-flex items-center gap-1 font-display italic text-accent/90 hover:text-accent transition-colors cursor-pointer"
          >
            <Feather className="h-3 w-3" />
            <span>Stage Direction</span>
          </button>

          {latestEntry && (
            <button
              type="button"
              onClick={() => {
                setExpanded(false)
                setDismissedId(latestEntry.id)
              }}
              title="Fade narration away until next beat"
              className="inline-flex items-center text-faint hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
