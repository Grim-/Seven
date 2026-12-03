import { useEffect, useMemo, useState } from 'react'
import {
  Bot,
  Crown,
  Eye,
  Flame,
  Layers,
  MessageCircle,
  Skull,
  Tent,
  User,
  UserMinus,
  UserPlus,
  Users,
  X
} from 'lucide-react'
import {
  Classes,
  Progression,
  recordHealth,
  resourcesOf
} from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import { isNpcAlive } from '@shared/game/npcRoles'
import { pointsDistanceFeet } from '@shared/game/nav'
import { showName } from '@shared/ids'
import type { MapToken } from '../../maps/TokenLayer'
import { SheetPortrait } from '../../data/SheetPortrait'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useEscapeLayer } from '../../../lib/escape'
import { useViewPlace } from '../../../lib/viewPlace'
import { cn } from '../../../lib/cn'
import { toast } from '../../../store/toasts'
import { buffChips } from '../battle/buffChips'
import { useDialogue } from '../dialogue/dialogueStore'
import { useGameplaySettings } from '../settings/gameplaySettingsStore'
import { useGameState } from '../state/gameStateStore'
import { PARTY_CIRCLE_SPEAKER } from './PlayerChatOverlay'

export interface PartyHubProps {
  open: boolean
  world: string
  saveId: string | null
  mapId: string
  placeKey: string | null
  player: string | null
  partyIds: string[]
  tokens: MapToken[]
  catalog: Catalog | null
  roundSeconds: number
  tileWidth?: number
  tileFeet?: number
  onInspect: (sheet: string) => void
  onClose: () => void
}

type StageTab = 'company' | 'camp' | 'nearby'

function classSubtitle(tok: MapToken, catalog: Catalog | null): string | null {
  if (!tok.visitor.game || !catalog) return null
  const ent = GameEntity.fromRecord(tok.visitor.game, catalog)
  const cls = ent.comp(Classes)?.held ?? []
  if (cls.length) return cls.map((c) => `${c.title} · Lv.${c.level}`).join(', ')
  const prog = ent.comp(Progression)
  return prog ? `Lv.${prog.level}` : null
}

function resourceTone(stat: string): string {
  const k = stat.toLowerCase()
  if (k.includes('mana') || k.includes('mp') || k.includes('arcana')) return 'bg-tint-purple'
  if (k.includes('stamina') || k.includes('sp') || k.includes('energy')) return 'bg-ok'
  return 'bg-tint-cyan'
}

/**
 * Illustrated RPG Party Staging (Hades / Fire Emblem / Persona style):
 * - Frameless atmospheric vignette floating directly over the living map
 * - Tall full-bleed character portrait figures standing side-by-side — zero nested boxes or admin tables
 * - Focused character lifts forward with a clean minimal action strip floating below
 * - Live 1-click toggle between Single Party Crest and Following Group travel on the map
 */
export function PartyHub({
  open,
  world,
  saveId,
  mapId,
  placeKey,
  player,
  partyIds,
  tokens,
  catalog,
  roundSeconds,
  tileWidth = 64,
  tileFeet = 5,
  onInspect,
  onClose
}: PartyHubProps) {
  useEscapeLayer(open, onClose)

  const autoAiIds = useGameState((s) => s.autoAiIds)
  const toggleAutoAi = useGameState((s) => s.toggleAutoAi)
  const partyTravelMode = useGameplaySettings((s) => s.settings.partyTravelMode)
  const updateSettings = useGameplaySettings((s) => s.update)
  const openConversation = useDialogue((s) => s.openConversation)

  const [tab, setTab] = useState<StageTab>('company')
  const [focusedSheet, setFocusedSheet] = useState<string | null>(null)
  const [busySheet, setBusySheet] = useState<string | null>(null)

  const reserveKey = `play.partyReserve.${world}.${saveId ?? 'default'}`
  const [reserveIds, setReserveIds] = useViewPlace<string[]>(reserveKey, [])

  const partySet = useMemo(() => new Set(partyIds.length ? partyIds : (player ? [player] : [])), [partyIds, player])
  const reserveSet = useMemo(
    () => new Set(reserveIds.filter((id) => !partySet.has(id) && id !== player)),
    [reserveIds, partySet, player]
  )
  const autoAiSet = useMemo(() => new Set(autoAiIds), [autoAiIds])

  const playerToken = useMemo(
    () => (player ? (tokens.find((t) => t.visitor.sheet === player) ?? null) : null),
    [tokens, player]
  )

  const activeMembers = useMemo(() => {
    const out = tokens.filter((t) => Boolean(t.visitor.sheet) && partySet.has(t.visitor.sheet))
    return out.sort((a, b) => {
      if (a.visitor.sheet === player) return -1
      if (b.visitor.sheet === player) return 1
      return showName(a.visitor.name).localeCompare(showName(b.visitor.name))
    })
  }, [tokens, partySet, player])

  const reserveMembers = useMemo(
    () => tokens.filter((t) => Boolean(t.visitor.sheet) && reserveSet.has(t.visitor.sheet)),
    [tokens, reserveSet]
  )

  const nearbyFaces = useMemo(() => {
    return tokens
      .filter(
        (t) =>
          Boolean(t.visitor.sheet) &&
          !partySet.has(t.visitor.sheet) &&
          !reserveSet.has(t.visitor.sheet) &&
          isNpcAlive(null, t.visitor.game, catalog)
      )
      .map((t) => ({
        token: t,
        feet: playerToken
          ? Math.round(pointsDistanceFeet(playerToken.at, t.at, Math.max(1, tileWidth), Math.max(1, tileFeet)))
          : 0
      }))
      .sort((a, b) => a.feet - b.feet)
      .slice(0, 8)
  }, [tokens, partySet, reserveSet, catalog, playerToken, tileWidth, tileFeet])

  const shownTokens = useMemo<MapToken[]>(() => {
    if (tab === 'camp') return reserveMembers
    if (tab === 'nearby') return nearbyFaces.map((x) => x.token)
    return activeMembers
  }, [tab, activeMembers, reserveMembers, nearbyFaces])

  const distanceBySheet = useMemo(
    () => new Map(nearbyFaces.map((x) => [x.token.visitor.sheet, x.feet])),
    [nearbyFaces]
  )

  // Keep focus pointed at a visible character in the current lineup
  useEffect(() => {
    if (!open) return
    if (tab === 'camp' && reserveMembers.length === 0) {
      setTab('company')
      return
    }
    if (focusedSheet && shownTokens.some((t) => t.visitor.sheet === focusedSheet)) return
    setFocusedSheet(shownTokens[0]?.visitor.sheet ?? null)
  }, [open, tab, reserveMembers.length, shownTokens, focusedSheet])

  if (!open) return null

  const companionCount = activeMembers.filter((m) => m.visitor.sheet !== player).length
  const focusedToken = shownTokens.find((t) => t.visitor.sheet === focusedSheet) ?? shownTokens[0] ?? null
  const focusedIsLeader = Boolean(focusedToken && focusedToken.visitor.sheet === player)
  const focusedIsAuto = Boolean(
    focusedToken && (autoAiSet.has(focusedToken.visitor.sheet) || autoAiSet.has(focusedToken.visitor.token))
  )

  const sendToReserve = async (sheet: string, name: string) => {
    if (!saveId || busySheet || sheet === player) return
    setBusySheet(sheet)
    try {
      await engine('saves.removePartyMember', { id: saveId, sheet })
      setReserveIds([...new Set([...reserveIds, sheet])])
      toast.info('Resting at Camp', `${showName(name)} will wait safely at camp.`)
    } catch (err) {
      failed('Could not move companion to camp')(err)
    } finally {
      setBusySheet(null)
    }
  }

  const bringIntoCompany = async (sheet: string, name: string) => {
    if (!saveId || busySheet) return
    setBusySheet(sheet)
    try {
      await engine('saves.addPartyMember', { id: saveId, sheet, map: mapId, place: placeKey })
      setReserveIds(reserveIds.filter((id) => id !== sheet))
      setTab('company')
      setFocusedSheet(sheet)
      toast.success('Joined Your Company', `${showName(name)} now travels with you.`)
    } catch (err) {
      failed('Could not recruit companion')(err)
    } finally {
      setBusySheet(null)
    }
  }

  const toggleTravelMode = () => {
    const next = partyTravelMode === 'crest' ? 'group' : 'crest'
    updateSettings({ partyTravelMode: next })
    toast.info(
      next === 'crest' ? 'Single Party Crest' : 'Following Group',
      next === 'crest'
        ? 'Your company travels together under one crest on the map.'
        : 'Companions visibly trail behind you across the map.'
    )
  }

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex flex-col justify-between overflow-hidden bg-gradient-to-b from-bg/88 via-bg/58 to-bg/95 backdrop-blur-[5px] font-ui text-ink select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {/* AMBIENT STAGE RADIAL LIGHT */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_50%_at_50%_54%,color-mix(in_srgb,var(--color-accent)_12%,transparent)_0%,transparent_70%)]" />

      {/* TOP FRAMELESS NAVIGATION STRIP */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-8 pt-6 pb-2">
        <div className="flex items-baseline gap-7">
          <h1 className="font-display text-[24px] font-bold tracking-tight text-ink">
            Your Company
          </h1>

          <nav className="flex items-center gap-5 text-[12.5px]">
            {(
              [
                { id: 'company', label: 'Traveling', count: activeMembers.length, show: true },
                { id: 'camp', label: 'At Camp', count: reserveMembers.length, show: reserveMembers.length > 0 },
                { id: 'nearby', label: 'Nearby', count: nearbyFaces.length, show: nearbyFaces.length > 0 && Boolean(saveId) }
              ] as const
            )
              .filter((item) => item.show)
              .map((item) => {
                const active = tab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'relative pb-1.5 font-medium transition-colors cursor-pointer',
                      active ? 'text-ink' : 'text-dim/75 hover:text-ink'
                    )}
                  >
                    <span>{item.label}</span>
                    <span className="ml-1.5 font-data text-[10.5px] text-faint">{item.count}</span>
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-accent to-transparent" />
                    )}
                  </button>
                )
              })}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          {/* LIVE MAP TRAVEL MODE TOGGLE */}
          <button
            type="button"
            onClick={toggleTravelMode}
            title="Switch how your company appears and moves on the map"
            className="flex items-center gap-2 text-[12px] font-medium text-dim hover:text-ink transition-colors cursor-pointer"
          >
            {partyTravelMode === 'crest' ? (
              <Layers className="h-4 w-4 text-accent" />
            ) : (
              <Users className="h-4 w-4 text-tint-cyan" />
            )}
            <span>{partyTravelMode === 'crest' ? 'Map: Single Crest' : 'Map: Following Group'}</span>
          </button>

          <span className="h-4 w-px bg-line/40" />

          {/* GATHER PARTY GROUP CONVERSATION */}
          <button
            type="button"
            onClick={() => {
              onClose()
              openConversation(PARTY_CIRCLE_SPEAKER, 'Party Circle')
            }}
            className="flex items-center gap-1.5 text-[12.5px] font-semibold text-accent hover:opacity-85 transition-opacity cursor-pointer"
          >
            <Flame className="h-4 w-4" />
            <span>{companionCount > 0 ? 'Gather Around' : 'Speak Aloud'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Return to map (Esc)"
            className="ml-1 flex h-8 w-8 items-center justify-center text-dim hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* CENTER STAGE — TALL ILLUSTRATED CHARACTER PORTRAIT LINEUP */}
      <main
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-x-auto px-8 py-4"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        {shownTokens.length === 0 ? (
          <div className="text-center font-body text-[15px] italic text-dim">
            You walk alone for now. Speak to people along your journey to invite them into your company.
          </div>
        ) : (
          <div className="flex items-end justify-center gap-6 sm:gap-8">
            {shownTokens.map((tok) => {
              const sheet = tok.visitor.sheet
              const isFocused = focusedToken?.visitor.sheet === sheet
              const isLeader = sheet === player
              const hp = recordHealth(tok.visitor.game, catalog)
              const alive = isNpcAlive(null, tok.visitor.game, catalog)
              const hpPct = hp && hp.max > 0 ? Math.max(0, Math.min(100, Math.round((hp.cur / hp.max) * 100))) : 100
              const ent = tok.visitor.game && catalog ? GameEntity.fromRecord(tok.visitor.game, catalog) : null
              const pools = ent ? resourcesOf(ent).filter((r) => r.stat !== 'health' && r.stat !== 'hp') : []
              const buffs = tok.visitor.game ? buffChips(tok.visitor.game, catalog, roundSeconds) : []
              const subtitle =
                tab === 'nearby'
                  ? `${distanceBySheet.get(sheet) ?? 0} ft away${tok.visitor.faction ? ` · ${tok.visitor.faction}` : ''}`
                  : (classSubtitle(tok, catalog) ?? tok.visitor.faction ?? (isLeader ? 'Protagonist' : 'Companion'))

              return (
                <div
                  key={sheet}
                  role="button"
                  tabIndex={0}
                  onMouseEnter={() => setFocusedSheet(sheet)}
                  onClick={(e) => {
                    e.stopPropagation()
                    setFocusedSheet(sheet)
                  }}
                  onDoubleClick={() => {
                    onClose()
                    if (isLeader) onInspect(sheet)
                    else openConversation(sheet, tok.visitor.name)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setFocusedSheet(sheet)
                    }
                  }}
                  className={cn(
                    'group relative flex flex-col items-center transition-all duration-300 cursor-pointer outline-none',
                    isFocused
                      ? '-translate-y-3 scale-[1.03] opacity-100 z-20'
                      : 'opacity-72 hover:opacity-95 z-10'
                  )}
                >
                  {/* FLOOR HALO REFLECTION UNDER FOCUSED CHARACTER */}
                  <div
                    className={cn(
                      'pointer-events-none absolute -bottom-5 left-1/2 h-8 w-[88%] -translate-x-1/2 rounded-full blur-xl transition-opacity duration-300',
                      isFocused
                        ? isLeader
                          ? 'bg-accent/40 opacity-100'
                          : tab === 'nearby'
                            ? 'bg-tint-purple/35 opacity-95'
                            : 'bg-tint-cyan/35 opacity-100'
                        : 'opacity-0'
                    )}
                  />

                  {/* TALL FULL-BLEED PORTRAIT MONOLITH */}
                  <div
                    className={cn(
                      'relative h-[340px] w-[212px] sm:h-[404px] sm:w-[244px] overflow-hidden transition-all duration-300',
                      !alive && 'grayscale',
                      isFocused
                        ? isLeader
                          ? 'shadow-[0_24px_60px_color-mix(in_srgb,var(--color-shade)_85%,transparent),0_0_32px_color-mix(in_srgb,var(--color-accent)_calc(26%*var(--glow)),transparent)]'
                          : 'shadow-[0_24px_60px_color-mix(in_srgb,var(--color-shade)_85%,transparent),0_0_32px_color-mix(in_srgb,var(--color-tint-cyan)_calc(24%*var(--glow)),transparent)]'
                        : 'shadow-[0_18px_42px_color-mix(in_srgb,var(--color-shade)_75%,transparent)]'
                    )}
                  >
                    {/* PORTRAIT ARTWORK */}
                    {tok.visitor.image ? (
                      <SheetPortrait
                        image={tok.visitor.image}
                        className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-panel/90 via-well/80 to-bg">
                        <span className="font-display text-[56px] font-bold tracking-tight text-dim/35">
                          {showName(tok.visitor.name).slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                    )}

                    {/* SUBTLE TOP-EDGE HAIRLINE WHEN FOCUSED */}
                    <div
                      className={cn(
                        'pointer-events-none absolute inset-x-0 top-0 h-[2px] transition-opacity duration-300',
                        isFocused
                          ? isLeader
                            ? 'bg-gradient-to-r from-transparent via-accent to-transparent opacity-100'
                            : 'bg-gradient-to-r from-transparent via-tint-cyan to-transparent opacity-100'
                          : 'opacity-0'
                      )}
                    />

                    {/* QUIET FLOATING BUFF WISPS (TOP-LEFT) */}
                    {buffs.length > 0 && alive && (
                      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
                        {buffs.slice(0, 3).map((b) => (
                          <span
                            key={b}
                            className="bg-bg/70 px-1.5 py-0.5 text-[9.5px] font-medium text-tint-purple backdrop-blur-sm"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* FALLEN MARK */}
                    {!alive && (
                      <div className="pointer-events-none absolute inset-x-0 top-1/3 flex items-center justify-center gap-1.5 bg-bg/80 py-2 text-[11px] font-bold tracking-widest text-alert">
                        <Skull className="h-4 w-4" />
                        <span>FALLEN</span>
                      </div>
                    )}

                    {/* DEEP BOTTOM VIGNETTE + INTEGRATED NAME & RAZOR-THIN VITALS */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-gradient-to-t from-bg via-bg/82 to-transparent px-4 pb-3.5 pt-24">
                      <div className="flex items-center gap-1.5">
                        {isLeader && <Crown className="h-4 w-4 shrink-0 text-accent" />}
                        <span className="truncate font-display text-[21px] font-bold leading-none tracking-tight text-ink">
                          {showName(tok.visitor.name)}
                        </span>
                      </div>

                      <span className="truncate font-body text-[12px] italic text-dim/90">
                        {subtitle}
                      </span>

                      {/* RAZOR-THIN VITALS HAIRLINES */}
                      {hp && (
                        <div className="mt-1 flex flex-col gap-1.5">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-baseline justify-between font-data text-[10px]">
                              <span className="text-dim/80">HP</span>
                              <span className={cn('font-semibold', !alive ? 'text-alert' : 'text-ink')}>
                                {Math.max(0, hp.cur)} / {hp.max}
                              </span>
                            </div>
                            <div className="h-[3px] w-full overflow-hidden bg-line/35">
                              <div
                                className={cn(
                                  'h-full transition-all duration-300',
                                  !alive ? 'bg-line/40' : hpPct <= 30 ? 'bg-alert' : 'bg-ok'
                                )}
                                style={{ width: `${hpPct}%` }}
                              />
                            </div>
                          </div>

                          {pools.slice(0, 2).map((r) => {
                            const pct = r.max > 0 ? Math.max(0, Math.min(100, (r.current / r.max) * 100)) : 0
                            return (
                              <div key={r.stat} className="flex flex-col gap-0.5">
                                <div className="flex items-baseline justify-between font-data text-[9.5px] text-dim/75">
                                  <span className="truncate">{r.label}</span>
                                  <span>
                                    {Math.round(r.current)} / {Math.round(r.max)}
                                  </span>
                                </div>
                                <div className="h-[2px] w-full overflow-hidden bg-line/30">
                                  <div
                                    className={cn('h-full transition-all duration-300', resourceTone(r.stat))}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {/* BOTTOM FLOATING FOCUSED CHARACTER ACTION RIBBON (ZERO BOXES) */}
      <footer className="relative z-10 flex min-h-[76px] flex-col items-center justify-center gap-2 px-8 pb-6 pt-1">
        {focusedToken && (
          <>
            <div className="h-px w-64 bg-gradient-to-r from-transparent via-line/60 to-transparent" />
            <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-[13px] font-medium">
              {tab === 'company' && !focusedIsLeader && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    openConversation(focusedToken.visitor.sheet, focusedToken.visitor.name)
                  }}
                  className="flex items-center gap-2 text-accent hover:opacity-80 transition-opacity cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Speak with {showName(focusedToken.visitor.name)}</span>
                </button>
              )}

              {tab === 'camp' && saveId && (
                <button
                  type="button"
                  disabled={busySheet === focusedToken.visitor.sheet}
                  onClick={() => void bringIntoCompany(focusedToken.visitor.sheet, focusedToken.visitor.name)}
                  className="flex items-center gap-2 text-accent hover:opacity-80 transition-opacity cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Rejoin Company</span>
                </button>
              )}

              {tab === 'nearby' && saveId && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      openConversation(focusedToken.visitor.sheet, focusedToken.visitor.name)
                    }}
                    className="flex items-center gap-2 text-ink hover:text-accent transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4 text-accent" />
                    <span>Speak</span>
                  </button>
                  <button
                    type="button"
                    disabled={busySheet === focusedToken.visitor.sheet}
                    onClick={() => void bringIntoCompany(focusedToken.visitor.sheet, focusedToken.visitor.name)}
                    className="flex items-center gap-2 text-accent hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Invite to Company</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose()
                  onInspect(focusedToken.visitor.sheet)
                }}
                className="flex items-center gap-2 text-ink/90 hover:text-accent transition-colors cursor-pointer"
              >
                <Eye className="h-4 w-4 text-dim" />
                <span>Character Sheet</span>
              </button>

              {tab === 'company' && (
                <button
                  type="button"
                  onClick={() => toggleAutoAi(focusedToken.visitor.sheet)}
                  className="flex items-center gap-2 text-dim hover:text-ink transition-colors cursor-pointer"
                >
                  {focusedIsAuto ? <Bot className="h-4 w-4 text-accent" /> : <User className="h-4 w-4 text-dim" />}
                  <span>{focusedIsAuto ? 'Battle: Auto-AI' : 'Battle: Manual'}</span>
                </button>
              )}

              {tab === 'company' && !focusedIsLeader && saveId && (
                <button
                  type="button"
                  disabled={busySheet === focusedToken.visitor.sheet}
                  onClick={() => void sendToReserve(focusedToken.visitor.sheet, focusedToken.visitor.name)}
                  className="flex items-center gap-2 text-dim hover:text-ink transition-colors cursor-pointer"
                >
                  <Tent className="h-4 w-4" />
                  <span>Rest at Camp</span>
                </button>
              )}

              {tab === 'camp' && (
                <button
                  type="button"
                  onClick={() => setReserveIds(reserveIds.filter((id) => id !== focusedToken.visitor.sheet))}
                  className="flex items-center gap-2 text-dim hover:text-alert transition-colors cursor-pointer"
                >
                  <UserMinus className="h-4 w-4" />
                  <span>Part Ways</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>
    </div>
  )
}
