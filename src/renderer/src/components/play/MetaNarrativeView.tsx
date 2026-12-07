import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  FastForward,
  Feather,
  Flame,
  Gavel,
  Play,
  Shield,
  Sparkles,
  Square,
  Swords
} from 'lucide-react'
import { STANCE_BADGE, getFactionStance, type StoredFaction } from '@shared/game/factions'
import { matchingFactionAuthority } from '@shared/game/components'
import type { Catalog, EntityRecord } from '@shared/game/core'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useEscapeLayer } from '../../lib/escape'
import { useLive } from '../../lib/useLive'
import { toast } from '../../store/toasts'
import { Button } from '../ui'
import { Markdown } from '../chat/Markdown'
import { parseRoleplay } from '../chat/Roleplay'
import { useEntryPreview } from '../entries/entryPreview'
import { OutcomeChoices } from '../worldEvents/OutcomeChoices'
import { useMetaScene } from '../worldEvents/useMetaScene'
import { useWorldEvent } from '../worldEvents/useWorldEvents'
import { messageText } from '../worldEvents/messageText'
import { seatsOf, type TableSeat } from '../worldEvents/seats'
import { CONTINUE_PROMPT, aftermathPrompt, beginPrompt } from '../worldEvents/metaPrompts'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { VisualEffectsLayer } from '../backdrop/VisualEffectsLayer'
import { CharacterStandee, StageBackdrop, openArtMenu } from './stageVisuals'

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

/**
 * Large, unboxed Hades/Fire-Emblem figurehead standee rising directly over the confrontation stage.
 */
function FigureheadStandee({
  seat,
  faction,
  speaking,
  dimmed,
  align,
  onInspectSheet,
  onInspectFaction
}: {
  seat: TableSeat
  faction: StoredFaction | null
  speaking: boolean
  dimmed: boolean
  align: 'left' | 'right' | 'center'
  onInspectSheet: (sheet: string) => void
  onInspectFaction: (faction: StoredFaction) => void
}) {
  const preview = useEntryPreview(seat.sheet ? `@sheet:${seat.sheet}` : '')
  const image = preview && !('missing' in preview) ? (preview.image ?? null) : null
  const label = (preview && !('missing' in preview) ? preview.title : '') || seat.name || faction?.name || 'Figurehead'
  const canInspect = Boolean(seat.sheet || faction)

  return (
    <button
      type="button"
      disabled={!canInspect}
      onClick={() => {
        if (seat.sheet) onInspectSheet(seat.sheet)
        else if (faction) onInspectFaction(faction)
      }}
      title={canInspect ? `Inspect ${label}` : undefined}
      className={cn(
        'group relative flex h-full flex-1 max-w-[440px] flex-col justify-end overflow-hidden text-left transition-all duration-500',
        canInspect && 'cursor-pointer',
        speaking ? 'z-20 scale-[1.03] opacity-100' : dimmed ? 'z-10 opacity-65 hover:opacity-95' : 'z-15 opacity-95'
      )}
    >
      <div className="absolute inset-0">
        <CharacterStandee
          image={image}
          name={label}
          align={align === 'center' ? 'center' : 'left'}
          className={cn(align === 'right' && 'scale-x-[-1]')}
        />
      </div>

      {/* Floating name & faction nameplate tucked cleanly near the standee's shoulder/waist */}
      <div
        className={cn(
          'relative z-20 mb-[34vh] flex flex-col px-6 pb-3 pt-10 transition-opacity',
          align === 'right' ? 'items-end text-right' : align === 'center' ? 'items-center text-center' : 'items-start text-left'
        )}
      >
        <div className="flex items-center gap-2">
          {speaking && <span className="h-2 w-2 rounded-full bg-accent animate-pulse shadow-[0_0_12px_var(--color-accent)]" />}
          <span
            className={cn(
              'font-display text-[22px] font-bold leading-tight drop-shadow-[0_2px_12px_color-mix(in_srgb,var(--color-shade)_98%,transparent)]',
              speaking ? 'text-accent' : 'text-ink'
            )}
          >
            {label}
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-[11.5px] drop-shadow">
          {faction && <span className="font-semibold text-ink/90">{faction.name}</span>}
          {seat.role && <span className="italic text-dim">· {seat.role}</span>}
          <span className="inline-flex items-center gap-0.5 font-data text-[10.5px] text-accent">
            <Shield className="h-3 w-3" />
            {seat.power}
          </span>
        </div>
      </div>
    </button>
  )
}

type PlaqueTab = 'chronicle' | 'briefing' | 'outcomes'

/**
 * Dramatic Comic / Hades Confrontation Stage for Political & Meta-Narrative World Events.
 * Replaces the grey text wall and corporate DIRECTOR CUTS sidebar with:
 * - Full-bleed painted scene backdrop (with 1-click Generate/Pick Scene Art)
 * - Huge unboxed opposing figurehead standees facing off across the stage
 * - Fluid-expanding lower comic story plaque (compact 36vh default ⇄ 68vh full reading folio)
 */
export function MetaNarrativeView({
  worldId,
  eventId,
  sessionId,
  playerSheet = null,
  playerName = null,
  playerGame = null,
  catalog = null,
  atmosphere = null,
  onInspectSheet,
  onClose
}: {
  worldId: string
  eventId: string
  sessionId: string | null
  playerSheet?: string | null
  playerName?: string | null
  playerGame?: EntityRecord | null
  catalog?: Catalog | null
  atmosphere?: {
    effects?: readonly VisualEffectInstance[]
    weather?: string | null
    moodPreset?: string | null
    moodStrength?: number
  } | null
  onInspectSheet: (sheet: string) => void
  onClose: () => void
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const ev = useWorldEvent(eventId, worldId)
  const factions = useLive(() => engine('factions.list', { world: worldId, layer: 'play' }), 'factions.changed', [worldId]) ?? []
  const scene = useMetaScene(worldId, eventId, sessionId)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [plaqueTab, setPlaqueTab] = useState<PlaqueTab>('chronicle')
  const [expanded, setExpanded] = useState(false)
  const [backdropArt, setBackdropArt] = useState<string | null>(null)
  const [selectedFaction, setSelectedFaction] = useState<StoredFaction | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEscapeLayer(true, onClose)

  const lastMsg = scene.messages[scene.messages.length - 1]
  const lastLen = lastMsg ? messageText(lastMsg).length : 0
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [scene.messages.length, lastLen, scene.running, expanded, plaqueTab])

  if (!ev) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-bg p-6 font-ui text-dim">
        <span className="font-display text-[16px] italic">Setting the stage…</span>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Return to World
        </Button>
      </div>
    )
  }

  const rawSeats = seatsOf(ev)
  const factionById = new Map(factions.map((f) => [f.id, f]))

  // Player-as-Figurehead: if the player holds diplomatic `faction_authority` for a participating faction,
  // they step directly onto that side of the opposing figurehead stage!
  let activeFigurehead: { factionName: string; title: string } | null = null
  const seats: TableSeat[] = []
  for (const s of rawSeats) {
    if (!activeFigurehead && s.faction && playerSheet) {
      const auth = matchingFactionAuthority(playerGame, catalog, {
        factionId: s.faction,
        requiredPower: 'diplomacy'
      })
      if (auth) {
        const factionName = factionById.get(s.faction)?.name ?? s.faction
        activeFigurehead = { factionName, title: auth.title }
        seats.push({
          ...s,
          sheet: playerSheet,
          name: playerName || s.name,
          role: `You · ${auth.title}`
        })
        continue
      }
    }
    seats.push(s)
  }

  const said = scene.messages.filter((m) => m.role === 'assistant').map(messageText)
  const speaker = lastSpeaker(said)?.toLowerCase() ?? null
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

  const started = scene.messages.some((m) => m.role === 'assistant' || m.role === 'user')
  const shownMessages = expanded ? scene.messages : scene.messages.slice(-2)

  const handleSendDirector = () => {
    const trimmed = input.trim()
    if (!trimmed) return
    setPlaqueTab('chronicle')
    const outgoing = activeFigurehead
      ? `[${activeFigurehead.title} ${playerName || 'Player'} speaking for ${activeFigurehead.factionName}]: ${trimmed}`
      : trimmed
    scene.send(outgoing)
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
    <div ref={stageRef} className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* 1. FULL-BLEED DRAMATIC PAINTED SCENE BACKDROP */}
      <StageBackdrop
        backdropImage={backdropArt}
        dayPhase="dusk"
        darken="medium"
      />

      {/* SPLIT-PASS MULTI-EFFECT VISUAL STACK: Lighting z-[1], Atmosphere/Lens z-[18] over standees z-15 & under plaque z-25, Impact z-[45] */}
      <VisualEffectsLayer
        effects={atmosphere?.effects}
        weather={atmosphere?.weather}
        moodPreset={atmosphere?.moodPreset}
        moodStrength={atmosphere?.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[18]"
        impactZ="z-[45]"
        targetRef={stageRef}
        busScope="play"
      />

      {/* 2. TOP DRAMATIC EVENT HEADER (FLOATING CLEANLY OVER ART — ZERO DARK BAR!) */}
      <header className="relative z-30 flex shrink-0 items-start justify-between gap-4 px-6 pt-4 select-none">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Flame className="h-5 w-5 shrink-0 text-accent drop-shadow" />
            <h1 className="font-display text-[28px] font-bold leading-none text-ink drop-shadow-[0_2px_12px_color-mix(in_srgb,var(--color-shade)_98%,transparent)]">
              {ev.title}
            </h1>
            <span className="font-data text-[10.5px] font-bold caps-8 text-accent">
              {ev.resolution ? ev.resolution.outcomeLabel : ev.status === 'active' ? 'Live Scene' : 'Dormant'}
            </span>
          </div>

          {tensions.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] drop-shadow">
              {tensions.map((t) => {
                const badge = STANCE_BADGE[t.stance]
                return (
                  <span key={t.id} className="inline-flex items-center gap-1.5 text-dim">
                    <Swords className="h-3 w-3 text-alert" />
                    <span className="font-semibold text-ink/90">{t.a}</span>
                    <span className="text-faint">↔</span>
                    <span className="font-semibold text-ink/90">{t.b}</span>
                    <span className={cn('font-data text-[10px] font-bold caps-5', badge.cls.split(' ')[0])}>
                      · {badge.label}
                    </span>
                  </span>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: 'Event Scene Art',
                currentImage: backdropArt,
                prompt: `Dramatic painted fantasy RPG confrontation backdrop for "${ev.title}"${ev.premise ? ` — ${ev.premise.slice(0, 180)}` : ''}, cinematic dusk lighting, moody comic book atmosphere, painterly environment, no text`,
                onPicked: (assetId) => setBackdropArt(assetId)
              })
            }
            title="Generate or pick a painted backdrop for this confrontation"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span className="hidden sm:inline">Scene Art</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Return to world [Esc]"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return</span>
          </button>
        </div>
      </header>

      {/* 3. OPPOSING UNBOXED FIGUREHEADS FACING OFF ACROSS THE STAGE! */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 top-14 z-15 flex items-end justify-between px-4 md:px-10">
        {seats.length > 0 ? (
          seats.slice(0, 4).map((seat, idx) => {
            const faction = seat.faction ? (factionById.get(seat.faction) ?? null) : null
            const nameHint = (seat.name || faction?.name || '').toLowerCase()
            const speaking = Boolean(
              speaker && nameHint && (nameHint === speaker || nameHint.includes(speaker) || speaker.includes(nameHint))
            )
            const align =
              seats.length === 1
                ? 'center'
                : idx === 0
                  ? 'left'
                  : idx === seats.length - 1
                    ? 'right'
                    : 'center'
            return (
              <div key={seat.key} className="pointer-events-auto flex h-full flex-1 justify-center">
                <FigureheadStandee
                  seat={seat}
                  faction={faction}
                  speaking={speaking}
                  dimmed={Boolean(speaker) && !speaking}
                  align={align}
                  onInspectSheet={onInspectSheet}
                  onInspectFaction={setSelectedFaction}
                />
              </div>
            )
          })
        ) : null}
      </div>

      {/* FLOATING FACTION INSPECT RIBBON WHEN A FACTION IS CLICKED */}
      {selectedFaction && (
        <div className="shell-slate relative z-30 mx-auto mt-2 flex max-w-[600px] items-center justify-between gap-4 border-l-2 border-l-accent px-4 py-2 text-[12px] shadow-xl">
          <div className="min-w-0">
            <strong className="font-display text-[14px] text-ink">{selectedFaction.name}</strong>
            <span className="ml-2 font-data text-[10.5px] text-accent">Power {selectedFaction.power ?? 0}</span>
            {selectedFaction.description && <p className="mt-0.5 text-dim">{selectedFaction.description}</p>}
          </div>
          <button
            type="button"
            onClick={() => setSelectedFaction(null)}
            className="text-[11px] text-faint hover:text-ink cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4. SCULPTED FLUID-EXPANDING LOWER STORY PLAQUE (NO CORPORATE SIDEBAR!) */}
      <section
        style={{ '--c': 'var(--color-accent)' } as CSSProperties}
        className={cn(
          'shell-slate absolute inset-x-4 bottom-4 z-25 mx-auto flex w-full max-w-[1060px] flex-col p-0 shadow-[0_26px_76px_color-mix(in_srgb,var(--color-shade)_95%,transparent)] transition-[height] duration-300 ease-out',
          expanded ? 'h-[68vh]' : 'h-[min(37vh,320px)] min-h-[236px]'
        )}
      >
        {/* TOP RIDGE: PLAQUE TABS + SCULPTED DIRECTOR CUES + FLUID EXPAND */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/25 bg-gradient-to-r from-accent/12 via-transparent to-transparent px-5 py-2 select-none">
          <div className="flex items-center gap-1">
            {([
              { id: 'chronicle' as const, label: 'Scene', icon: <Feather className="h-3.5 w-3.5" /> },
              { id: 'briefing' as const, label: 'Stakes & Rumours', icon: <BookOpen className="h-3.5 w-3.5" /> },
              ...(ev.outcomes.length > 0 || ev.resolution
                ? [{ id: 'outcomes' as const, label: 'Resolution', icon: <Gavel className="h-3.5 w-3.5" /> }]
                : [])
            ]).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPlaqueTab(t.id)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 px-3 font-display text-[12px] font-bold transition-colors cursor-pointer',
                  plaqueTab === t.id
                    ? 'border-b-2 border-accent text-accent'
                    : 'text-dim hover:text-ink'
                )}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!started ? (
              <button
                type="button"
                disabled={scene.running || busy || !scene.session}
                onClick={() => {
                  setPlaqueTab('chronicle')
                  scene.send(beginPrompt(ev.title))
                }}
                className="shell-slate inline-flex h-7 items-center gap-1.5 border-l-2 border-l-accent bg-accent/18 px-3 font-display text-[11.5px] font-bold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                <span>Begin Scene</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={scene.running || !scene.session}
                onClick={() => {
                  setPlaqueTab('chronicle')
                  scene.send(CONTINUE_PROMPT)
                }}
                className="shell-slate inline-flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-45 cursor-pointer"
              >
                <FastForward className="h-3 w-3" />
                <span>Continue</span>
              </button>
            )}

            {DIRECTOR_CUES.map((c) => (
              <button
                key={c.label}
                type="button"
                disabled={scene.running || !scene.session}
                onClick={() => {
                  setPlaqueTab('chronicle')
                  scene.send(c.text)
                }}
                className="shell-slate hidden sm:inline-flex h-7 items-center px-2.5 text-[10.5px] font-medium text-dim hover:text-ink disabled:opacity-40 cursor-pointer"
              >
                {c.label}
              </button>
            ))}

            {ev.resolution && (
              <button
                type="button"
                disabled={scene.running || !scene.session}
                onClick={() => {
                  setPlaqueTab('chronicle')
                  scene.send(aftermathPrompt(ev.resolution!.outcomeLabel))
                }}
                className="shell-slate inline-flex h-7 items-center gap-1 px-2.5 text-[10.5px] font-semibold text-tint-cyan hover:text-ink disabled:opacity-40 cursor-pointer"
              >
                <Play className="h-3 w-3" />
                <span>Aftermath</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Compact stage view' : 'Expand to read full chronicle'}
              className="shell-slate inline-flex h-7 items-center gap-1 px-2.5 text-[10.5px] font-semibold text-dim hover:text-accent cursor-pointer"
            >
              {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              <span>{expanded ? 'Compact' : 'Read Full'}</span>
            </button>
          </div>
        </div>

        {/* PLAQUE BODY */}
        <div
          ref={scrollRef}
          onWheel={(e) => {
            if (plaqueTab === 'chronicle' && !expanded && e.deltaY < -18 && scene.messages.length > 2) {
              setExpanded(true)
            }
          }}
          className="min-h-0 flex-1 overflow-y-auto px-6 py-3.5 font-body text-[14.5px] leading-[1.72] text-ink select-text"
        >
          {plaqueTab === 'briefing' ? (
            <div className="mx-auto flex max-w-[74ch] flex-col gap-4">
              {ev.premise ? (
                <Markdown text={ev.premise} className="font-body text-[14.5px] leading-[1.72] text-ink/95" />
              ) : (
                <p className="italic text-faint">No written briefing for this event.</p>
              )}
              {ev.rumours.length > 0 && (
                <div className="flex flex-col gap-2 border-t border-line/25 pt-3">
                  <span className="font-display text-[14px] font-bold text-accent">Whispers &amp; Rumours</span>
                  {ev.rumours.map((r) => (
                    <div key={r.id} className="border-l-2 border-accent/45 pl-3 text-[13px] text-dim">
                      {r.headline && <strong className="block font-display text-ink">{r.headline}</strong>}
                      <span className="italic">&ldquo;{r.text}&rdquo;</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : plaqueTab === 'outcomes' ? (
            <div className="mx-auto max-w-[68ch]">
              <OutcomeChoices ev={ev} busy={busy || scene.running} onResolve={handleResolve} />
            </div>
          ) : scene.messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              {ev.premise ? (
                <p className="line-clamp-3 max-w-[68ch] font-body text-[14.5px] italic text-ink/90">
                  {ev.premise}
                </p>
              ) : (
                <p className="font-body text-[14.5px] italic text-dim">
                  The rivals stand face to face. Begin the scene to watch them clash, bargain, or break.
                </p>
              )}
              <button
                type="button"
                disabled={scene.running || !scene.session}
                onClick={() => scene.send(beginPrompt(ev.title))}
                className="shell-slate inline-flex h-9 items-center gap-2 border-l-2 border-l-accent bg-accent/20 px-5 font-display text-[13px] font-bold text-accent shadow-lg transition-all hover:bg-accent hover:text-on-accent cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Begin Scene</span>
              </button>
            </div>
          ) : (
            <div className="mx-auto flex max-w-[76ch] flex-col gap-4">
              {shownMessages.map((m) => {
                const body = messageText(m)
                const isAssistant = m.role === 'assistant'
                if (!body && !isAssistant) return null
                return (
                  <div key={m.id} className="flex flex-col gap-1">
                    {!isAssistant && (
                      <span className="font-display text-[11.5px] font-semibold italic text-tint-purple">
                        Stage Direction
                      </span>
                    )}
                    {body ? (
                      isAssistant ? (
                        <Markdown text={body} className="font-body text-[14.5px] leading-[1.72] text-ink/95" />
                      ) : (
                        <p className="italic text-dim">{body}</p>
                      )
                    ) : (
                      <span className="animate-pulse italic text-[13px] text-dim">Unfolding the confrontation…</span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* MINIMAL IN-PLAQUE STAGE DIRECTION LINE */}
        <div className="flex shrink-0 items-center gap-3 border-t border-line/20 px-6 py-2.5">
          <Feather className="h-4 w-4 shrink-0 text-tint-purple" />
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSendDirector()
              }
            }}
            placeholder={
              activeFigurehead
                ? `Speak as ${activeFigurehead.title} of ${activeFigurehead.factionName}…`
                : 'Steer the confrontation, introduce a twist, or cue a character…'
            }
            className="min-h-[34px] max-h-[88px] flex-1 resize-none bg-transparent py-1.5 font-body text-[13.5px] leading-snug text-ink placeholder:text-faint/75 focus:outline-none"
          />
          {scene.running ? (
            <button
              type="button"
              onClick={scene.stop}
              className="shell-slate flex h-8 shrink-0 items-center gap-1.5 border-l-2 border-l-alert px-3 text-[11.5px] font-semibold text-alert hover:bg-alert hover:text-on-accent cursor-pointer"
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSendDirector}
              disabled={!input.trim() || !scene.session}
              className={cn(
                'shell-slate flex h-8 shrink-0 items-center gap-1.5 px-3.5 font-display text-[12px] font-bold transition-all',
                input.trim() && scene.session
                  ? 'border-l-2 border-l-accent text-accent hover:bg-accent hover:text-on-accent cursor-pointer'
                  : 'text-faint opacity-45 cursor-not-allowed'
              )}
            >
              <span>{activeFigurehead ? 'Speak' : 'Direct'}</span>
              <CornerDownLeft className="h-3 w-3" />
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
