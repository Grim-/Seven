import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Feather,
  Flame,
  Pin,
  ScrollText,
  Sparkles,
  Swords
} from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { Markdown } from '../../../chat/Markdown'
import { ShellFace, VirtualGrid, VirtualList } from '../../../ui'
import { isWaiting, useWorldEvents } from '../../../worldEvents/useWorldEvents'
import { useSessions } from '../../../../store/sessions'
import { noteFailure } from '../../../../store/problems'
import { cn } from '../../../../lib/cn'
import { findGameplaySession } from '../../gameplaySession'
import { useGameState } from '../../state/gameStateStore'
import { usePlayMode } from '../../state/playModeStore'
import { useCurrentSave } from '../../useSaves'
import { useDialogue } from '../../dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from '../../hud/AgentNarrationStream'
import { registerGameScreen, type ScreenProps } from '../registry'

function messageTextOf(m: ChatMessage): string {
  return m.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim()
}

function messageImagesOf(m: ChatMessage): string[] {
  const out: string[] = []
  if (m.attachments?.length) {
    for (const id of m.attachments) if (id && !out.includes(id)) out.push(id)
  }
  for (const part of m.parts) {
    if (part.type === 'tool' && part.images?.length) {
      for (const id of part.images) if (id && !out.includes(id)) out.push(id)
    }
  }
  return out
}

type ChronicleTab = 'board' | 'chronicle'

/**
 * In-World Chronicle & Town Notice Board (`Journal [J]`).
 * - Notice Board: Active, waiting, and resolved World Events pinned as physical `ShellFace`
 *   flyers + circulating whispers & rumours (click any active flyer to enter its confrontation stage!)
 * - Chronicle: Complete adventure prose & DM-generated illustrations right inside Play View,
 *   completely decoupled from Chat View.
 */
function ChronicleScreen({ onClose }: ScreenProps) {
  const worldId = useGameState((s) => s.world) ?? ''
  const save = useCurrentSave(worldId)
  const worldEvents = useWorldEvents(worldId)
  const enterMeta = usePlayMode((s) => s.enterMeta)
  const openConversation = useDialogue((s) => s.openConversation)

  const sessions = useSessions((s) => s.list)
  const gameplaySession = findGameplaySession(sessions, worldId || null, save?.id ?? null)
  const sessionId = gameplaySession?.id ?? null
  const sessionMessages = useSessions((s) => (sessionId ? s.messages[sessionId] : undefined))

  const [tab, setTab] = useState<ChronicleTab>(() => (worldEvents.some(isWaiting) ? 'board' : 'chronicle'))
  const boardScrollRef = useRef<HTMLDivElement>(null)
  const storyScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sessionId) return
    void useSessions.getState().load(sessionId).catch(noteFailure('play', 'Could not load adventure chronicle'))
  }, [sessionId])

  const sortedEvents = useMemo(() => {
    const rank = (status: string, waiting: boolean, resolved: boolean) =>
      waiting ? 0 : status === 'active' ? 1 : resolved ? 2 : 3
    return [...worldEvents].sort(
      (a, b) =>
        rank(a.status, isWaiting(a), Boolean(a.resolution)) -
        rank(b.status, isWaiting(b), Boolean(b.resolution))
    )
  }, [worldEvents])

  const rumours = useMemo(() => {
    const out: { id: string; eventTitle: string; headline?: string; text: string }[] = []
    for (const ev of worldEvents) {
      for (const r of ev.rumours ?? []) {
        out.push({ id: `${ev.id}:${r.id}`, eventTitle: ev.title, headline: r.headline, text: r.text })
      }
    }
    return out
  }, [worldEvents])

  const storyBeats = useMemo(() => {
    if (!sessionMessages?.length) return []
    return sessionMessages
      .map((m) => ({
        id: m.id,
        role: m.role,
        text: messageTextOf(m),
        images: messageImagesOf(m),
        at: m.createdAt
      }))
      .filter((b) => b.text.length > 0 || b.images.length > 0)
  }, [sessionMessages])

  const waitingCount = worldEvents.filter(isWaiting).length

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-ink">
      {/* CLEAN DISPLAY TAB STRIP (NO SAAS PILL BAR!) */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/25 pb-2 select-none">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setTab('board')}
            className={cn(
              'inline-flex items-center gap-1.5 pb-1 font-display text-[15px] font-bold transition-colors cursor-pointer',
              tab === 'board' ? 'border-b-2 border-accent text-accent' : 'text-dim hover:text-ink'
            )}
          >
            <Pin className="h-3.5 w-3.5" />
            <span>Notice Board</span>
            {waitingCount > 0 && (
              <span className="font-data text-[10px] font-extrabold text-accent">({waitingCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('chronicle')}
            className={cn(
              'inline-flex items-center gap-1.5 pb-1 font-display text-[15px] font-bold transition-colors cursor-pointer',
              tab === 'chronicle' ? 'border-b-2 border-accent text-accent' : 'text-dim hover:text-ink'
            )}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>The Chronicle</span>
            {storyBeats.length > 0 && (
              <span className="font-data text-[10px] text-faint">({storyBeats.length})</span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose?.()
            openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
          }}
          className="shell-slate inline-flex h-7 items-center gap-1.5 border-l-2 border-l-tint-purple px-2.5 text-[11px] font-semibold text-tint-purple hover:bg-tint-purple hover:text-on-accent cursor-pointer"
        >
          <Feather className="h-3 w-3" />
          <span>Stage Direction</span>
        </button>
      </div>

      {/* TAB 1: TOWN NOTICE BOARD (PINNED SHELLFACE FLYERS + RUMOUR SLIPS) */}
      {tab === 'board' ? (
        <div ref={boardScrollRef} className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-6">
          {sortedEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-dim">
              <ScrollText className="h-9 w-9 text-faint/45" />
              <p className="font-display text-[17px] font-semibold text-ink">The Board Stands Clear</p>
              <p className="max-w-[360px] font-body text-[13px] text-dim">
                Political confrontations, city contracts, and regional crises will be pinned here as the world turns.
              </p>
            </div>
          ) : (
            <VirtualGrid
              count={sortedEvents.length}
              scroller={boardScrollRef}
              cellMin={210}
              gap={16}
              estimateRow={260}
              keyOf={(i) => sortedEvents[i].id}
              className="p-1"
            >
              {(idx) => {
                const ev = sortedEvents[idx]
                const waiting = isWaiting(ev)
                const resolved = Boolean(ev.resolution)
                const cardColor = waiting
                  ? 'var(--color-accent)'
                  : resolved
                    ? 'var(--color-ok)'
                    : ev.status === 'active'
                      ? 'var(--color-tint-cyan)'
                      : 'var(--color-faint)'
                const tilt = idx % 3 === 0 ? '-rotate-[0.8deg]' : idx % 3 === 1 ? 'rotate-[0.7deg]' : 'rotate-0'
                const isAmbush = ev.tags.some((t) => t.toLowerCase().includes('ambush'))

                return (
                  <div
                    onClick={() => {
                      onClose?.()
                      enterMeta(ev.id)
                    }}
                    className={cn(
                      'group relative transition-all duration-200 hover:rotate-0 hover:-translate-y-1 cursor-pointer',
                      tilt,
                      !waiting && !resolved && ev.status !== 'active' && 'opacity-70 hover:opacity-100'
                    )}
                  >
                    <ShellFace
                      title={ev.title}
                      tags={[
                        resolved
                          ? 'Resolved'
                          : waiting
                            ? 'Live Now'
                            : ev.status === 'active'
                              ? 'Unfolding'
                              : 'Rumoured'
                      ]}
                      marks={ev.scope.refId ? [ev.scope.refId] : [ev.scope.level]}
                      color={cardColor}
                      art={
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-accent/18 via-surface/75 to-bg text-accent/80">
                          {isAmbush ? (
                            <Swords className="h-10 w-10 text-alert stroke-[1.35]" />
                          ) : waiting ? (
                            <Flame className="h-10 w-10 text-accent stroke-[1.35]" />
                          ) : (
                            <ScrollText className="h-10 w-10 text-dim stroke-[1.35]" />
                          )}
                        </div>
                      }
                      type={resolved ? ev.resolution?.outcomeLabel : 'Click to step into the scene'}
                      body={
                        <p className="line-clamp-4 font-body text-[12px] leading-snug text-dim">
                          {ev.premise || 'Word spreads through the streets of trouble brewing.'}
                        </p>
                      }
                      stats={[
                        ...(ev.outcomes.length > 0
                          ? [{ key: 'paths', label: 'Outcomes', value: String(ev.outcomes.length) }]
                          : []),
                        ...(ev.rumours.length > 0
                          ? [{ key: 'whispers', label: 'Rumours', value: String(ev.rumours.length) }]
                          : [])
                      ]}
                      foot={ev.tags.slice(0, 3).join(' · ') || undefined}
                      className={cn(
                        'card-face',
                        waiting && 'ring-1 ring-accent/70 shadow-[0_12px_30px_color-mix(in_srgb,var(--color-accent)_22%,transparent)]'
                      )}
                    />
                  </div>
                )
              }}
            </VirtualGrid>
          )}

          {/* PINNED WHISPERS & RUMOURS */}
          {rumours.length > 0 && (
            <div className="border-t border-line/25 pt-4">
              <h3 className="mb-3 font-display text-[16px] font-bold text-ink">Whispers in the Streets</h3>
              <VirtualGrid
                count={rumours.length}
                scroller={boardScrollRef}
                cellMin={300}
                gap={12}
                estimateRow={76}
                keyOf={(i) => rumours[i].id}
              >
                {(i) => {
                  const r = rumours[i]
                  return (
                    <div className="border-l-2 border-accent/55 pl-3.5 py-1">
                      {r.headline && (
                        <div className="font-display text-[13.5px] font-semibold text-ink">{r.headline}</div>
                      )}
                      <p className="font-body text-[13px] italic leading-relaxed text-dim">&ldquo;{r.text}&rdquo;</p>
                      <span className="text-[10px] text-faint">— regarding {r.eventTitle}</span>
                    </div>
                  )
                }}
              </VirtualGrid>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: OPEN STORYBOOK ADVENTURE CHRONICLE */
        <div ref={storyScrollRef} className="min-h-0 flex-1 overflow-y-auto px-2 pr-3">
          {storyBeats.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-dim">
              <Sparkles className="h-8 w-8 text-accent/60" />
              <p className="font-display text-[17px] font-semibold text-ink">First Page Blank</p>
              <p className="max-w-[360px] font-body text-[13px] text-dim">
                Speak with characters in the world or use Stage Direction — every turn of your adventure is chronicled right here.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-[68ch] pb-6">
              <VirtualList
                count={storyBeats.length}
                scroller={storyScrollRef}
                estimate={140}
                gap={20}
                overscan={6}
                keyOf={(i) => storyBeats[i].id}
              >
                {(i) => {
                  const beat = storyBeats[i]
                  const isDm = beat.role === 'assistant'
                  return (
                    <article
                      className={cn(
                        'flex flex-col gap-2',
                        !isDm && 'border-l-2 border-tint-cyan/50 pl-4'
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={cn(
                            'font-display text-[12.5px] font-semibold',
                            isDm ? 'text-accent' : 'text-tint-cyan'
                          )}
                        >
                          {isDm ? 'Chronicle' : 'Your Turn'}
                        </span>
                        <span className="font-data text-[9.5px] text-faint">
                          {new Date(beat.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {beat.images.length > 0 && (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {beat.images.map((imgId) => (
                            <div key={imgId} className="overflow-hidden shadow-xl">
                              <AssetMedia id={imgId} className="max-h-[260px] w-full object-cover" />
                            </div>
                          ))}
                        </div>
                      )}

                      {beat.text && (
                        isDm ? (
                          <Markdown text={beat.text} className="font-body text-[14.5px] leading-[1.74] text-ink/95" />
                        ) : (
                          <p className="font-body text-[13.5px] italic leading-relaxed text-dim whitespace-pre-wrap">
                            {beat.text}
                          </p>
                        )
                      )}
                    </article>
                  )
                }}
              </VirtualList>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

registerGameScreen({
  id: 'chronicle',
  label: 'Chronicle',
  key: 'j',
  icon: <ScrollText />,
  order: 45,
  defaultSize: { w: 860, h: 580 },
  Screen: ChronicleScreen
})
