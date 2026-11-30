import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  CornerDownLeft,
  FastForward,
  Flame,
  Play,
  Shield,
  Sparkles,
  Square,
  Swords
} from 'lucide-react'
import { STANCE_BADGE, getFactionStance, type StoredFaction } from '@shared/game/factions'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useEscapeLayer } from '../../lib/escape'
import { useLive } from '../../lib/useLive'
import { toast } from '../../store/toasts'
import { Button, Eyebrow, StatusBadge } from '../ui'
import { Markdown } from '../chat/Markdown'
import { parseRoleplay } from '../chat/Roleplay'
import { useEntryPreview } from '../entries/entryPreview'
import { SheetPortrait } from '../data/SheetPortrait'
import { OutcomeChoices } from '../worldEvents/OutcomeChoices'
import { useMetaScene } from '../worldEvents/useMetaScene'
import { useWorldEvent } from '../worldEvents/useWorldEvents'
import { messageText } from '../worldEvents/messageText'
import { seatsOf, type TableSeat } from '../worldEvents/seats'
import { CONTINUE_PROMPT, aftermathPrompt, beginPrompt } from '../worldEvents/metaPrompts'

const DIRECTOR_CUES: { label: string; text: string }[] = [
  { label: 'Escalate', text: 'Raise the stakes and sharpen the conflict between the factions or forces involved.' },
  { label: 'Complication', text: 'Introduce an unexpected turn, secret, or cost that complicates the situation.' },
  { label: 'Push Decision', text: 'Bring the scene to a decisive turning point where an outcome must be chosen.' }
]

function lastSpeaker(texts: string[]): string | null {
  for (let i = texts.length - 1; i >= 0; i--) {
    const beats = parseRoleplay(texts[i]).filter((b) => b.speaker)
    if (beats.length) return beats[beats.length - 1].speaker
  }
  return null
}

function InPlaySeatCard({
  seat,
  faction,
  speaking,
  onInspectSheet,
  onInspectFaction
}: {
  seat: TableSeat
  faction: StoredFaction | null
  speaking: boolean
  onInspectSheet: (sheet: string) => void
  onInspectFaction: (faction: StoredFaction) => void
}) {
  const preview = useEntryPreview(seat.sheet ? `@sheet:${seat.sheet}` : '')
  const image = preview && !('missing' in preview) ? (preview.image ?? null) : null
  const label = (preview && !('missing' in preview) ? preview.title : '') || seat.name || faction?.name || 'Participant'
  const canInspect = Boolean(seat.sheet || faction)

  return (
    <button
      type="button"
      disabled={!canInspect}
      onClick={() => {
        if (seat.sheet) onInspectSheet(seat.sheet)
        else if (faction) onInspectFaction(faction)
      }}
      title={canInspect ? `Inspect ${label} inside Play View` : undefined}
      className={cn(
        'flex min-w-[11rem] items-center gap-2.5 border px-2.5 py-2 text-left transition-all',
        canInspect && 'cursor-pointer hover:border-accent/80',
        speaking
          ? 'border-accent bg-accent/10 shadow-[0_0_16px_color-mix(in_srgb,var(--color-accent)_calc(28%*var(--glow)),transparent)]'
          : 'border-line/50 tone-well-60'
      )}
    >
      <div className={cn('h-10 w-10 shrink-0 overflow-hidden border', speaking ? 'border-accent' : 'border-line-strong tone-well-80')}>
        {seat.sheet ? (
          <SheetPortrait image={image} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center font-label text-[14px] text-secondary-ink">
            {label.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className={cn('truncate text-[12px] font-semibold', speaking ? 'text-accent' : 'text-ink')}>
            {label}
          </span>
          {speaking && <span className="h-1.5 w-1.5 shrink-0 bg-accent animate-pulse" />}
        </div>
        {faction && <div className="truncate font-label text-[9px] caps-5 text-secondary-ink">{faction.name}</div>}
        <div className="mt-0.5 flex items-center gap-2 text-[10px] text-dim">
          {seat.role && <span className="truncate">{seat.role}</span>}
          <span className="inline-flex shrink-0 items-center gap-0.5 font-data text-[10px] text-faint" title="Power">
            <Shield className="h-2.5 w-2.5" />
            {seat.power}
          </span>
        </div>
      </div>
    </button>
  )
}

/**
 * Dedicated full-viewport Meta-Narrative World Event view rendered strictly inside Play View.
 * Zero redirects to Chat or Data — longform LLM scene chronicle, Round Table seats,
 * Director Cues, Director Input, and Live-Scored Outcome Resolution all happen right here.
 */
export function MetaNarrativeView({
  worldId,
  eventId,
  sessionId,
  onInspectSheet,
  onClose
}: {
  worldId: string
  eventId: string
  sessionId: string | null
  onInspectSheet: (sheet: string) => void
  onClose: () => void
}) {
  const ev = useWorldEvent(eventId, worldId)
  const factions = useLive(() => engine('factions.list', { world: worldId, layer: 'play' }), 'factions.changed', [worldId]) ?? []
  const scene = useMetaScene(worldId, eventId, sessionId)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedFaction, setSelectedFaction] = useState<StoredFaction | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEscapeLayer(true, onClose)

  const lastMsg = scene.messages[scene.messages.length - 1]
  const lastLen = lastMsg ? messageText(lastMsg).length : 0
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [scene.messages.length, lastLen, scene.running])

  if (!ev) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-bg p-6 font-ui text-dim">
        <span>Loading world event…</span>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Return to World
        </Button>
      </div>
    )
  }

  const seats = seatsOf(ev)
  const said = scene.messages.filter((m) => m.role === 'assistant').map(messageText)
  const speaker = lastSpeaker(said)?.toLowerCase() ?? null
  const factionById = new Map(factions.map((f) => [f.id, f]))
  const involvedFactionIds = [...new Set(seats.map((s) => s.faction).filter((x): x is string => Boolean(x)))]
  const tensions: { id: string; a: string; b: string; stance: keyof typeof STANCE_BADGE }[] = []
  for (let i = 0; i < involvedFactionIds.length; i++) {
    for (let j = i + 1; j < involvedFactionIds.length; j++) {
      const a = involvedFactionIds[i]
      const b = involvedFactionIds[j]
      tensions.push({
        id: `${a}:${b}`,
        a: factionById.get(a)?.name ?? a,
        b: factionById.get(b)?.name ?? b,
        stance: getFactionStance(factions, a, b)
      })
    }
  }

  const scopeText = ev.scope.refId ? `${ev.scope.level} · ${ev.scope.refId}` : ev.scope.level
  const started = scene.messages.some((m) => m.role === 'assistant' || m.role === 'user')

  const handleSendDirector = () => {
    const trimmed = input.trim()
    if (!trimmed) return
    scene.send(trimmed)
    setInput('')
  }

  const handleResolve = (outcomeId: string | null) => {
    setBusy(true)
    void engine('worldEvents.resolve', { id: ev.id, worldId, outcomeId })
      .then((resolved) => {
        toast.success('Event Resolved', `${ev.title} — ${resolved.resolution?.outcomeLabel ?? 'Complete'}`)
      })
      .catch(failed('Could not resolve world event'))
      .finally(() => setBusy(false))
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* HEADER */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line/60 tone-panel-95 px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Flame className="h-4 w-4 shrink-0 text-accent" />
          <span className="truncate font-display text-[15px] font-bold text-ink">{ev.title}</span>
          <StatusBadge tone={ev.resolution ? 'ok' : ev.status === 'active' ? 'warn' : 'idle'}>
            {ev.resolution ? ev.resolution.outcomeLabel : ev.status === 'active' ? 'Active' : 'Dormant'}
          </StatusBadge>
          <StatusBadge tone="idle">{scopeText}</StatusBadge>
          {tensions.map((t) => {
            const badge = STANCE_BADGE[t.stance]
            return (
              <span
                key={t.id}
                className={cn('hidden items-center gap-1 border px-1.5 py-px text-[10px] xl:inline-flex', badge.cls)}
              >
                <Swords className="h-2.5 w-2.5" />
                <span>{t.a} ↔ {t.b}</span>
                <span className="font-label text-[8.5px] font-bold caps-5">{badge.label}</span>
              </span>
            )
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-8 shrink-0 items-center gap-1.5 border border-line/60 tone-well-80 px-3 text-[11px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return to World [Esc]</span>
        </button>
      </header>

      {/* ROUND TABLE SEATS */}
      {(seats.length > 0 || ev.premise) && (
        <div className="flex shrink-0 flex-col gap-2 border-b border-line/50 tone-surface-70 px-4 py-2.5">
          {ev.premise && (
            <div className="max-w-[92ch] font-body text-[12.5px] leading-relaxed text-dim">
              <Markdown text={ev.premise} />
            </div>
          )}
          {seats.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {seats.map((seat) => {
                const faction = seat.faction ? (factionById.get(seat.faction) ?? null) : null
                const nameHint = (seat.name || faction?.name || '').toLowerCase()
                const speaking = Boolean(
                  speaker && nameHint && (nameHint === speaker || nameHint.includes(speaker) || speaker.includes(nameHint))
                )
                return (
                  <InPlaySeatCard
                    key={seat.key}
                    seat={seat}
                    faction={faction}
                    speaking={speaking}
                    onInspectSheet={onInspectSheet}
                    onInspectFaction={setSelectedFaction}
                  />
                )
              })}
            </div>
          )}
          {selectedFaction && (
            <div className="flex items-center justify-between gap-3 border border-accent/40 bg-accent/10 px-3 py-1.5 text-[11.5px]">
              <div className="min-w-0">
                <strong className="text-ink">{selectedFaction.name}</strong>
                <span className="ml-2 font-data text-[10.5px] text-accent">Power {selectedFaction.power ?? 0}</span>
                {selectedFaction.description && (
                  <span className="ml-2 text-dim">— {selectedFaction.description}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFaction(null)}
                className="text-[10.5px] text-faint hover:text-ink cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      {/* MAIN TWO-COLUMN BODY: LONGFORM SCENE CHRONICLE (LEFT) + DIRECTOR CUES & OUTCOMES (RIGHT) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_340px]">
        {/* LEFT: LONGFORM SCENE CHRONICLE + DIRECTOR COMPOSER */}
        <div className="flex min-h-0 flex-col border-r border-line/50">
          <div
            ref={scrollRef}
            className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 font-body text-[14px] leading-[1.72] text-ink select-text"
          >
            {scene.messages.length === 0 ? (
              <div className="mx-auto my-auto flex max-w-[52ch] flex-col items-center gap-3 text-center">
                <Flame className="h-7 w-7 text-accent/70" />
                <p className="text-[13.5px] text-dim">
                  The Round Table is set. Begin the scene to watch the factions and key figures clash, negotiate, or conspire — or steer them directly below.
                </p>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Sparkles />}
                  disabled={scene.running || !scene.session}
                  onClick={() => scene.send(beginPrompt(ev.title))}
                >
                  Begin Scene
                </Button>
              </div>
            ) : (
              scene.messages.map((m) => {
                const body = messageText(m)
                const isAssistant = m.role === 'assistant'
                if (!body && !isAssistant) return null
                return (
                  <div
                    key={m.id}
                    className={cn(
                      'mx-auto w-full max-w-[70ch] border-l-2 pl-4',
                      isAssistant ? 'border-accent/70' : 'border-tint-cyan/60'
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between font-ui text-[10px] font-bold caps-8">
                      <span className={isAssistant ? 'text-accent' : 'text-tint-cyan'}>
                        {isAssistant ? 'Chronicle' : 'Director'}
                      </span>
                      <span className="font-normal text-faint">
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {body ? (
                      <Markdown text={body} className="font-body text-[14px] leading-[1.72] text-ink" />
                    ) : (
                      <span className="animate-pulse font-ui text-[12px] text-dim">Writing scene…</span>
                    )}
                  </div>
                )
              })
            )}
          </div>

          {/* DIRECTOR INPUT COMPOSER */}
          <div className="flex shrink-0 items-end gap-2 border-t border-line/50 tone-well-90 px-4 py-2.5">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSendDirector()
                }
              }}
              placeholder="Direct the scene, introduce a twist, or narrate an off-screen move… (Enter to send, Shift+Enter for newline)"
              className="min-h-[44px] max-h-[112px] flex-1 resize-none border border-line/70 tone-panel-70 px-3 py-1.5 font-body text-[13px] leading-snug text-ink placeholder:text-faint focus:border-accent outline-none"
            />
            {scene.running ? (
              <Button
                size="sm"
                variant="badge"
                onClick={scene.stop}
                className="h-[44px] shrink-0 border-alert/70 px-3.5 text-[11px] text-alert hover:bg-alert/15"
              >
                <Square className="h-3 w-3" />
                <span>Stop</span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                onClick={handleSendDirector}
                disabled={!input.trim() || !scene.session}
                className="h-[44px] shrink-0 px-4 text-[11px]"
              >
                <span>Direct</span>
                <CornerDownLeft className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* RIGHT: DIRECTOR CUES & RESOLUTION OUTCOMES */}
        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto tone-panel-70 p-4">
          <div className="flex flex-col gap-2">
            <Eyebrow>Director Cues</Eyebrow>
            <div className="flex flex-wrap gap-1.5">
              {!started ? (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Sparkles />}
                  disabled={scene.running || busy || !scene.session}
                  onClick={() => scene.send(beginPrompt(ev.title))}
                >
                  Begin Scene
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<FastForward />}
                  disabled={scene.running || !scene.session}
                  onClick={() => scene.send(CONTINUE_PROMPT)}
                >
                  Continue
                </Button>
              )}
              {DIRECTOR_CUES.map((c) => (
                <Button
                  key={c.label}
                  size="sm"
                  variant="ghost"
                  disabled={scene.running || !scene.session}
                  onClick={() => scene.send(c.text)}
                >
                  {c.label}
                </Button>
              ))}
              {ev.resolution && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Play />}
                  disabled={scene.running || !scene.session}
                  onClick={() => scene.send(aftermathPrompt(ev.resolution!.outcomeLabel))}
                >
                  Narrate Aftermath
                </Button>
              )}
            </div>
          </div>

          {(ev.outcomes.length > 0 || ev.resolution) && (
            <div className="flex flex-col gap-2 border-t border-line/45 pt-3">
              <Eyebrow>Resolution & World Impact</Eyebrow>
              <OutcomeChoices ev={ev} busy={busy || scene.running} onResolve={handleResolve} />
            </div>
          )}

          {ev.rumours.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-line/45 pt-3">
              <Eyebrow>Rumours in Circulation</Eyebrow>
              {ev.rumours.map((r) => (
                <div key={r.id} className="border-l-2 border-accent/40 pl-2.5 text-[11.5px] leading-relaxed text-dim">
                  {r.headline && <strong className="block text-ink">{r.headline}</strong>}
                  <span>“{r.text}”</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
