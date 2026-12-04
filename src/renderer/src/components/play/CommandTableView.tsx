import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Flame,
  Gavel,
  MessageCircle,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users
} from 'lucide-react'
import {
  matchingFactionAuthority,
  resolveFactionAuthorities,
  type FactionAuthorityRank
} from '@shared/game/components'
import type { Catalog, EntityRecord } from '@shared/game/core'
import type { CouncilDecree } from '@shared/game/commandTable'
import { getFactionStance, STANCE_BADGE, type StoredFaction } from '@shared/game/factions'
import { describeMutation } from '@shared/game/mutations'
import type { GameSave } from '@shared/game/save'
import type { WorldNpc } from '@shared/worldNpcs'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { cn } from '../../lib/cn'
import { toast } from '../../store/toasts'
import { ShellFace } from '../ui'
import { AssetMedia } from '../pictures/AssetMedia'
import { Markdown } from '../chat/Markdown'
import { MoodGlow } from '../shell/MoodGlow'
import { openMetaScene } from '../worldEvents/useMetaScene'
import { isWaiting, useWorldEvents } from '../worldEvents/useWorldEvents'
import { useDialogue } from './dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from './hud/AgentNarrationStream'
import { zoneMoodLight } from './hud/RegionBanner'
import { CharacterStandee, StageBackdrop, type StageDayPhase } from './stageVisuals'
import type { CommandTablePayload } from './state/playModeStore'

type TableTab = 'petitions' | 'diplomacy' | 'council'

interface CommandTableViewProps {
  world: string
  save: GameSave | null
  table: CommandTablePayload
  playerSheet: string
  playerGame: EntityRecord | null
  catalog: Catalog | null
  fallbackBackdropImage?: string | null
  dayPhase?: StageDayPhase
  clockLabel?: string | null
  onClose: () => void
}

/**
 * Full-viewport *Pathfinder: WOTR*–inspired Earned Diegetic Command Table & War Room Stage.
 * Unlocked ONLY when the player holds real `faction_authority` ECS authority and interacts with
 * a `command_table` Map Object, Place, or field Item (zero unsolicited HUD clutter).
 */
export function CommandTableView({
  world,
  save,
  table,
  playerSheet,
  playerGame,
  catalog,
  fallbackBackdropImage,
  dayPhase = 'day',
  clockLabel,
  onClose
}: CommandTableViewProps) {
  const [tab, setTab] = useState<TableTab>('petitions')
  const [selectedDecreeId, setSelectedDecreeId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const openConversation = useDialogue((s) => s.openConversation)

  const factionsList = useLive<StoredFaction[]>(
    () => engine('factions.list', { world, layer: 'play' }).catch(() => []),
    ['factions.changed', 'saves.changed'],
    [world]
  ) ?? []

  const worldNpcs = useLive<WorldNpc[]>(
    () => engine('npcs.list', { world, layer: 'play' }).catch(() => []),
    ['npcs.changed', 'saves.changed'],
    [world]
  ) ?? []

  const allEvents = useWorldEvents(world)

  const authorities = useMemo(() => resolveFactionAuthorities(playerGame, catalog), [playerGame, catalog])
  const activeAuth = useMemo(
    () =>
      matchingFactionAuthority(playerGame, catalog, {
        factionId: table.factionId || undefined,
        requiredRank: (table.requiredRank as FactionAuthorityRank | undefined) ?? 'envoy'
      }) ?? authorities[0] ?? null,
    [playerGame, catalog, table.factionId, table.requiredRank, authorities]
  )

  const activeFaction = useMemo(
    () => factionsList.find((f) => f.id === activeAuth?.factionId) ?? null,
    [factionsList, activeAuth?.factionId]
  )

  const decreesList = useLive<CouncilDecree[]>(
    () => engine('decrees.list', { world, factionId: activeAuth?.factionId ?? null }).catch(() => []),
    ['decrees.changed', 'saves.changed'],
    [world, activeAuth?.factionId]
  ) ?? []

  const visibleDecrees = useMemo(() => {
    const flags = save?.flags ?? {}
    return decreesList.filter((d) => !d.requireFlag || Boolean(flags[d.requireFlag]))
  }, [decreesList, save?.flags])

  const selectedDecree = useMemo(
    () => visibleDecrees.find((d) => d.id === selectedDecreeId) ?? visibleDecrees[0] ?? null,
    [visibleDecrees, selectedDecreeId]
  )

  const enactedMap = save?.enactedDecrees ?? {}

  const rivalFactions = useMemo(
    () => factionsList.filter((f) => f.id !== activeFaction?.id),
    [factionsList, activeFaction?.id]
  )

  const advisors = useMemo(() => {
    if (!activeFaction) return []
    return worldNpcs.filter((n) => !n.dead && n.faction === activeFaction.id).slice(0, 5)
  }, [worldNpcs, activeFaction])

  const factionActiveEvents = useMemo(() => {
    if (!activeFaction) return []
    return allEvents.filter((ev) => {
      if (!isWaiting(ev)) return false
      return ev.participants.some((p) => p.factionId === activeFaction.id || (p.kind === 'faction' && p.refId === activeFaction.id))
    })
  }, [allEvents, activeFaction])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const dlg = useDialogue.getState()
      if (dlg.conversationOpen || dlg.activeNode) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const signDecree = async (decree: CouncilDecree, optionId: string) => {
    if (!activeAuth || busy) return
    setBusy(true)
    try {
      const res = await engine('decrees.enact', {
        world,
        decreeId: decree.id,
        optionId,
        actorSheet: playerSheet,
        factionId: activeAuth.factionId
      })
      toast.success(`Sealed · ${decree.title}`, res.outcomeNote)
    } catch (err) {
      failed('Could not enact decree')(err)
    } finally {
      setBusy(false)
    }
  }

  const startSummit = async (targetFaction: StoredFaction) => {
    if (!activeAuth || busy) return
    setBusy(true)
    try {
      const { eventId } = await engine('commandTable.conveneSummit', {
        world,
        actorSheet: playerSheet,
        playerFactionId: activeAuth.factionId,
        targetFactionId: targetFaction.id
      })
      await openMetaScene(world, eventId)
    } catch (err) {
      failed(`Could not convene summit with ${targetFaction.name}`)(err)
    } finally {
      setBusy(false)
    }
  }

  const moodLight = useMemo(() => zoneMoodLight('hearth', 0.34), [])
  const backdrop = table.backdropImage || fallbackBackdropImage || null

  if (!activeAuth) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-8 select-none">
        <StageBackdrop backdropImage={backdrop} dayPhase={dayPhase} darken="deep" />
        <div className="shell-slate relative z-10 flex max-w-md flex-col items-center gap-4 border-t-2 border-t-warn p-7 text-center shadow-2xl">
          <Crown className="h-9 w-9 text-warn/80" />
          <h2 className="font-display text-[20px] font-bold text-ink">{table.title}</h2>
          <p className="font-serif text-[14px] leading-relaxed text-dim">
            Maps, wax seals, and dispatches cover the table — yet you hold no recognized command authority here. Earn rank within a faction to issue decrees and convene summits.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-accent px-4 font-display text-[12px] font-bold text-ink hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Step Back
          </button>
        </div>
      </div>
    )
  }

  const canDiplomacy = activeAuth.powers.includes('diplomacy')
  const pendingCount = visibleDecrees.filter((d) => !enactedMap[d.id]).length

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-bg select-none">
      <StageBackdrop backdropImage={backdrop} dayPhase={dayPhase} darken="medium" />
      {moodLight && (
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
          <MoodGlow light={moodLight} />
        </div>
      )}

      {/* FRAMELESS WAR ROOM HEADER */}
      <div className="relative z-20 flex flex-wrap items-start justify-between gap-4 px-6 pt-4 pb-2">
        <div
          className="flex flex-col gap-0.5"
          style={{ textShadow: '0 2px 14px color-mix(in srgb, var(--color-canvas) 95%, transparent)' }}
        >
          <div className="flex items-center gap-2 text-[11.5px] font-semibold text-accent">
            <Crown className="h-3.5 w-3.5" />
            <span>{activeAuth.title}</span>
            <span className="text-dim">· {activeFaction?.name || activeAuth.factionId}</span>
            {activeFaction && (
              <span className="inline-flex items-center gap-1 font-data text-ink/90">
                <Shield className="h-3 w-3 text-accent" />
                {activeFaction.power ?? 50} Power
              </span>
            )}
            {clockLabel && <span className="text-dim">· {clockLabel}</span>}
          </div>
          <h1 className="font-display text-[26px] font-bold leading-tight text-ink">{table.title}</h1>
          {table.subtitle && <p className="font-serif text-[13px] italic text-ink/75">{table.subtitle}</p>}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openConversation(STAGE_DIRECTION_SPEAKER, 'War Room · Stage Direction')}
            className="shell-slate flex h-9 items-center gap-1.5 px-3 font-ui text-[11.5px] font-semibold text-dim hover:text-accent cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Direct War Room
          </button>
          <button
            type="button"
            onClick={onClose}
            className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-accent px-3.5 font-display text-[12px] font-bold text-ink hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Leave Table
          </button>
        </div>
      </div>

      {/* DIEGETIC WAR ROOM STATION CRESTS */}
      <div className="relative z-20 flex items-center gap-2 px-6 pb-3">
        <button
          type="button"
          onClick={() => setTab('petitions')}
          className={cn(
            'shell-slate flex h-9 items-center gap-2 px-3.5 font-display text-[12px] font-bold transition-all cursor-pointer',
            tab === 'petitions' ? 'border-l-2 border-l-accent text-accent -translate-y-0.5' : 'text-dim hover:text-ink'
          )}
        >
          <ScrollText className="h-3.5 w-3.5" />
          Petitions & Decrees
          {pendingCount > 0 && <span className="font-data text-[10.5px] text-accent">({pendingCount})</span>}
        </button>

        <button
          type="button"
          onClick={() => setTab('diplomacy')}
          className={cn(
            'shell-slate flex h-9 items-center gap-2 px-3.5 font-display text-[12px] font-bold transition-all cursor-pointer',
            tab === 'diplomacy' ? 'border-l-2 border-l-tint-cyan text-tint-cyan -translate-y-0.5' : 'text-dim hover:text-ink'
          )}
        >
          <Swords className="h-3.5 w-3.5" />
          Diplomatic Envoys
          {factionActiveEvents.length > 0 && (
            <span className="font-data text-[10.5px] text-tint-cyan">({factionActiveEvents.length})</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('council')}
          className={cn(
            'shell-slate flex h-9 items-center gap-2 px-3.5 font-display text-[12px] font-bold transition-all cursor-pointer',
            tab === 'council' ? 'border-l-2 border-l-ok text-ok -translate-y-0.5' : 'text-dim hover:text-ink'
          )}
        >
          <Users className="h-3.5 w-3.5" />
          Council Advisors ({advisors.length})
        </button>
      </div>

      {/* TAB 1: PETITIONS & DECREES (WAX-SEALED SHELLFACE CARDS + SPLIT FOLIO) */}
      {tab === 'petitions' && (
        <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-hidden px-6 pb-5 lg:grid-cols-[300px_1fr]">
          {/* Sealed Decree Deck */}
          <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-1">
            {visibleDecrees.length === 0 ? (
              <div className="shell-slate p-5 text-center font-serif text-[13.5px] italic text-dim">
                No petitions await your seal right now. Ask your advisors or use Direct War Room to request new council crises from the DM.
              </div>
            ) : (
              visibleDecrees.map((dec) => {
                const enacted = enactedMap[dec.id]
                const isSel = selectedDecree?.id === dec.id
                return (
                  <button
                    key={dec.id}
                    type="button"
                    onClick={() => setSelectedDecreeId(dec.id)}
                    className={cn(
                      'text-left transition-transform duration-150 cursor-pointer',
                      isSel ? 'scale-[1.01]' : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5'
                    )}
                  >
                    <ShellFace
                      title={dec.title}
                      type={`${dec.category}${enacted ? ' · Sealed' : ''}`}
                      art={dec.image ? <AssetMedia id={dec.image} className="h-full w-full object-cover" /> : undefined}
                      body={<div className="line-clamp-2 font-serif text-[11.5px] text-dim">{dec.summary}</div>}
                      className={cn('min-h-[112px]', isSel && 'ring-2 ring-accent')}
                    />
                  </button>
                )
              })
            )}
          </div>

          {/* Active Petition Folio */}
          <div className="shell-slate flex min-h-0 flex-col overflow-hidden border-t-2 border-t-accent shadow-2xl">
            {!selectedDecree ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                <Gavel className="h-8 w-8 text-accent/55" />
                <span className="font-display text-[16px] font-bold text-ink">War Table Ready</span>
                <span className="max-w-sm font-serif text-[13.5px] italic text-dim">
                  Select a petition on the left to review its stakes and affix your seal, or convene a diplomatic summit with rival powers.
                </span>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col justify-between p-6 overflow-y-auto">
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3 border-b border-line/35 pb-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-[10px] font-bold caps-8 text-accent">
                        {selectedDecree.category} · Brought by {selectedDecree.petitionerName}
                      </span>
                      <h2 className="font-display text-[22px] font-bold text-ink">{selectedDecree.title}</h2>
                    </div>
                    {enactedMap[selectedDecree.id] && (
                      <span className="inline-flex items-center gap-1.5 border border-ok/45 bg-ok/10 px-2.5 py-1 font-display text-[11px] font-bold text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sealed: {enactedMap[selectedDecree.id].choiceLabel}
                      </span>
                    )}
                  </div>

                  <Markdown
                    text={selectedDecree.summary || 'Your council awaits your command.'}
                    className="font-serif text-[15px] leading-relaxed text-ink/90"
                  />
                </div>

                {/* Decree Choices */}
                <div className="mt-5 flex flex-col gap-2.5 border-t border-line/35 pt-4">
                  {selectedDecree.options.map((opt) => {
                    const alreadySealed = Boolean(enactedMap[selectedDecree.id])
                    const chosenThis = enactedMap[selectedDecree.id]?.choiceId === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={alreadySealed || busy}
                        onClick={() => void signDecree(selectedDecree, opt.id)}
                        className={cn(
                          'shell-slate flex flex-col gap-1 border-l-2 px-4 py-3 text-left transition-all',
                          chosenThis
                            ? 'border-l-ok bg-ok/10'
                            : alreadySealed
                              ? 'border-l-line/40 opacity-50 cursor-default'
                              : 'border-l-accent/80 hover:-translate-y-0.5 hover:border-l-accent cursor-pointer'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-[14px] font-bold text-ink">{opt.label}</span>
                          {opt.costPower ? (
                            <span className="inline-flex items-center gap-1 font-data text-[11px] font-bold text-warn">
                              <Flame className="h-3 w-3" />
                              {opt.costPower} Power
                            </span>
                          ) : null}
                        </div>
                        {opt.summary && <p className="font-serif text-[13px] text-dim">{opt.summary}</p>}
                        {opt.mutations.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {opt.mutations.slice(0, 4).map((m, mi) => (
                              <span key={mi} className="border border-line/40 tone-well-60 px-2 py-0.5 font-data text-[10px] text-secondary-ink">
                                {describeMutation(m)}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DIPLOMATIC ENVOYS & PLAYER-AS-FIGUREHEAD SUMMITS */}
      {tab === 'diplomacy' && (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          {factionActiveEvents.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="font-label text-[10.5px] font-bold caps-8 text-accent">Active Confrontations Involving Your Banner</span>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {factionActiveEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => void openMetaScene(world, ev.id).catch(failed('Could not open Meta-Event'))}
                    className="shell-slate flex items-center justify-between gap-3 border-l-2 border-l-accent px-4 py-3 text-left transition-all hover:-translate-y-0.5 cursor-pointer"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-display text-[14.5px] font-bold text-ink">{ev.title}</span>
                      <span className="line-clamp-2 font-serif text-[12.5px] text-dim">{ev.premise}</span>
                    </div>
                    <span className="shrink-0 font-display text-[12px] font-bold text-accent">Take Your Seat →</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {rivalFactions.map((fac) => {
              const stance = activeFaction ? getFactionStance(factionsList, activeFaction.id, fac.id) : fac.defaultStance
              const badge = STANCE_BADGE[stance]
              return (
                <div key={fac.id} className="shell-slate flex flex-col justify-between gap-3 border-l-2 border-l-tint-cyan/70 p-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-[16px] font-bold text-ink">{fac.name}</h3>
                      <span className={cn('border px-2 py-0.5 font-data text-[9.5px] font-bold', badge.cls)}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-data text-[11px] text-dim">
                      <Shield className="h-3.5 w-3.5 text-accent" />
                      <span>{fac.power ?? 50} Power</span>
                      {fac.doctrine && <span className="truncate italic">· {fac.doctrine}</span>}
                    </div>
                    {fac.description && (
                      <p className="line-clamp-3 font-serif text-[13px] leading-snug text-ink/80">{fac.description}</p>
                    )}
                  </div>

                  {canDiplomacy && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void startSummit(fac)}
                      className="shell-slate flex h-8 items-center justify-center gap-1.5 border-l-2 border-l-accent px-3 font-display text-[12px] font-bold text-ink hover:text-accent cursor-pointer"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      Convene Diplomatic Summit
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 3: UNBOXED COUNCIL ADVISORS STANDING AROUND THE WAR TABLE */}
      {tab === 'council' && (
        <div className="relative z-10 flex min-h-0 flex-1 items-end justify-center gap-5 overflow-hidden px-6 pb-8 pt-2">
          {advisors.length === 0 ? (
            <div className="mb-16 font-serif text-[14px] italic text-dim">
              No officers of {activeFaction?.name || activeAuth.factionId} are currently assigned to the council.
            </div>
          ) : (
            advisors.map((adv) => (
              <div
                key={adv.id}
                className="group relative flex h-full max-h-[58vh] w-[min(230px,24vw)] flex-col items-center justify-end"
              >
                <div
                  onClick={() => openConversation(`${world}/npc/${adv.id}`, adv.title)}
                  className="h-full w-full cursor-pointer transition-transform duration-200 group-hover:-translate-y-1.5"
                >
                  <CharacterStandee image={adv.image} name={adv.title} align="center" />
                </div>
                <div className="relative z-20 -mt-10 flex flex-col items-center gap-1.5">
                  <div className="shell-slate px-3 py-1 font-display text-[13px] font-bold text-ink shadow-lg">
                    {adv.title}
                  </div>
                  <button
                    type="button"
                    onClick={() => openConversation(`${world}/npc/${adv.id}`, adv.title)}
                    className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 font-ui text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
                  >
                    <MessageCircle className="h-3 w-3" />
                    Consult Advisor
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
