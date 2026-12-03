import { useMemo, useState } from 'react'
import {
  Bot,
  Crown,
  Eye,
  Flame,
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

function classSummary(tok: MapToken, catalog: Catalog | null): string | null {
  if (!tok.visitor.game || !catalog) return null
  const ent = GameEntity.fromRecord(tok.visitor.game, catalog)
  const cls = ent.comp(Classes)?.held ?? []
  if (cls.length) return cls.map((c) => `${c.title} Lv.${c.level}`).join(' · ')
  const prog = ent.comp(Progression)
  return prog ? `Lv.${prog.level}` : null
}

/**
 * Dedicated in-world Party Hub & Companion Circle:
 * - Talk 1-on-1 with any companion or gather the entire party in a Group Huddle
 * - Manage Active Squad vs. Camp Reserve so you can recruit anyone without bloating combat
 * - View full live vitals (HP + all resources + active buffs) and toggle Manual / Auto-AI stance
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
  const openConversation = useDialogue((s) => s.openConversation)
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

  const recruitableNearby = useMemo(() => {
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

  if (!open) return null

  const companionCount = activeMembers.filter((m) => m.visitor.sheet !== player).length

  const sendToReserve = async (sheet: string, name: string) => {
    if (!saveId || busySheet || sheet === player) return
    setBusySheet(sheet)
    try {
      await engine('saves.removePartyMember', { id: saveId, sheet })
      setReserveIds([...new Set([...reserveIds, sheet])])
      toast.info('Moved to Camp Reserve', `${showName(name)} will wait safely at camp.`)
    } catch (err) {
      failed('Could not move companion to reserve')(err)
    } finally {
      setBusySheet(null)
    }
  }

  const bringIntoSquad = async (sheet: string, name: string) => {
    if (!saveId || busySheet) return
    setBusySheet(sheet)
    try {
      await engine('saves.addPartyMember', { id: saveId, sheet, map: mapId, place: placeKey })
      setReserveIds(reserveIds.filter((id) => id !== sheet))
      toast.success('Joined Active Squad', `${showName(name)} is now traveling with your party!`)
    } catch (err) {
      failed('Could not add companion to party')(err)
    } finally {
      setBusySheet(null)
    }
  }

  const handleGroupHuddle = () => {
    onClose()
    openConversation(PARTY_CIRCLE_SPEAKER, 'Party Circle')
  }

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-scrim/65 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex h-[min(86vh,780px)] w-[min(1060px,95vw)] flex-col overflow-hidden border border-line-strong tone-panel-95 font-ui text-ink shadow-[0_24px_60px_color-mix(in_srgb,var(--color-shade)_92%,transparent)]">
        {/* HERO HEADER */}
        <header className="relative flex shrink-0 items-center justify-between gap-3 border-b border-line/60 tone-surface-85 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan">
              <Users className="h-4.5 w-4.5" />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="font-display text-[17px] font-bold leading-tight text-ink">
                Adventuring Party
              </span>
              <span className="text-[11px] text-dim">
                {activeMembers.length} active in squad
                {reserveMembers.length > 0 ? ` · ${reserveMembers.length} resting at camp` : ''}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleGroupHuddle}
              title="Open a group conversation with your traveling companions"
              className="flex h-8 items-center gap-1.5 border border-accent bg-accent/15 px-3 text-[11px] font-bold text-accent hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>
                {companionCount > 0 ? `Gather Party (${companionCount + 1})` : 'Campfire Monologue'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close Party Hub (Esc)"
              className="flex h-8 w-8 items-center justify-center border border-line/60 tone-well-75 text-dim hover:border-accent hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* BODY */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-5">
          {/* ACTIVE SQUAD */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-[10px] font-bold caps-8 text-tint-cyan">
                ACTIVE SQUAD ({activeMembers.length})
              </span>
              <span className="text-[10.5px] text-faint">
                Active members travel beside you and join combat formations
              </span>
            </div>

            {activeMembers.length === 0 ? (
              <div className="border border-line/40 tone-well-50 p-6 text-center text-[12px] text-faint">
                No party members placed on this map yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeMembers.map((tok) => {
                  const isLeader = tok.visitor.sheet === player
                  const hp = recordHealth(tok.visitor.game, catalog)
                  const alive = isNpcAlive(null, tok.visitor.game, catalog)
                  const hpPct = hp && hp.max > 0 ? Math.max(0, Math.min(100, Math.round((hp.cur / hp.max) * 100))) : 100
                  const ent = tok.visitor.game && catalog ? GameEntity.fromRecord(tok.visitor.game, catalog) : null
                  const pools = ent ? resourcesOf(ent).filter((r) => r.stat !== 'health' && r.stat !== 'hp') : []
                  const buffs = tok.visitor.game ? buffChips(tok.visitor.game, catalog, roundSeconds) : []
                  const clsText = classSummary(tok, catalog)
                  const isAuto = autoAiSet.has(tok.visitor.sheet) || autoAiSet.has(tok.visitor.token)

                  return (
                    <div
                      key={tok.visitor.sheet}
                      className={cn(
                        'flex flex-col justify-between gap-3 border p-3.5 transition-colors',
                        !alive
                          ? 'border-alert/50 tone-well-50 opacity-80'
                          : isLeader
                            ? 'border-accent/65 tone-well-70'
                            : 'border-line/55 tone-well-65 hover:border-tint-cyan/65'
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={cn(
                            'relative h-16 w-16 shrink-0 overflow-hidden border',
                            !alive ? 'border-alert grayscale' : isLeader ? 'border-accent' : 'border-tint-cyan/70'
                          )}
                        >
                          <SheetPortrait image={tok.visitor.image ?? null} className="h-full w-full object-cover" />
                          {!alive && (
                            <div className="absolute inset-0 flex items-center justify-center bg-scrim/65">
                              <Skull className="h-5 w-5 text-alert" />
                            </div>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[14px] font-bold text-ink">
                              {showName(tok.visitor.name)}
                            </span>
                            {isLeader ? (
                              <span className="inline-flex shrink-0 items-center gap-1 border border-accent/60 bg-accent/15 px-1.5 py-px font-label text-[8.5px] font-bold caps-5 text-accent">
                                <Crown className="h-2.5 w-2.5" />
                                LEADER
                              </span>
                            ) : (
                              <span className="shrink-0 border border-tint-cyan/50 bg-tint-cyan/10 px-1.5 py-px font-label text-[8.5px] font-bold caps-5 text-tint-cyan">
                                COMPANION
                              </span>
                            )}
                          </div>

                          <div className="truncate text-[10.5px] text-dim">
                            {[clsText, tok.visitor.faction].filter(Boolean).join(' · ') || 'Adventurer'}
                          </div>

                          {/* HP BAR */}
                          {hp && (
                            <div className="mt-0.5 flex flex-col gap-0.5">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-label text-[9px] font-bold caps-5 text-faint">HEALTH</span>
                                <span className={cn('font-data font-bold', !alive ? 'text-alert' : 'text-ink')}>
                                  {Math.max(0, hp.cur)}/{hp.max}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden tone-panel-90">
                                <div
                                  className={cn(
                                    'h-full transition-all',
                                    !alive ? 'bg-line/40' : hpPct <= 30 ? 'bg-alert' : 'bg-ok'
                                  )}
                                  style={{ width: `${hpPct}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* OTHER RESOURCE POOLS (MANA / STAMINA / FOCUS) */}
                          {pools.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-2">
                              {pools.map((r) => {
                                const pct = r.max > 0 ? Math.max(0, Math.min(100, (r.current / r.max) * 100)) : 0
                                const key = r.stat.toLowerCase()
                                const barCls = key.includes('mana')
                                  ? 'bg-tint-purple'
                                  : key.includes('stamina')
                                    ? 'bg-ok'
                                    : 'bg-tint-cyan'
                                return (
                                  <div key={r.stat} className="flex min-w-[82px] flex-1 flex-col gap-0.5">
                                    <div className="flex items-center justify-between text-[9px]">
                                      <span className="truncate text-dim">{r.label}</span>
                                      <span className="font-data text-faint">
                                        {Math.round(r.current)}/{Math.round(r.max)}
                                      </span>
                                    </div>
                                    <div className="h-1 w-full overflow-hidden tone-panel-90">
                                      <div className={cn('h-full', barCls)} style={{ width: `${pct}%` }} />
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}

                          {/* ACTIVE BUFFS */}
                          {buffs.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {buffs.slice(0, 5).map((b) => (
                                <span
                                  key={b}
                                  className="border border-tint-purple/50 bg-tint-purple/12 px-1.5 py-px text-[8.5px] font-semibold text-tint-purple"
                                >
                                  {b}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* COMPANION ACTIONS */}
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-line/35 pt-2.5 text-[10.5px] font-semibold">
                        {!isLeader && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              openConversation(tok.visitor.sheet, tok.visitor.name)
                            }}
                            className="flex h-7 items-center gap-1 border border-accent/65 bg-accent/12 px-2.5 text-accent hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>Talk</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            onClose()
                            onInspect(tok.visitor.sheet)
                          }}
                          className="flex h-7 items-center gap-1 border border-line/55 tone-panel-70 px-2.5 text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Sheet</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleAutoAi(tok.visitor.sheet)}
                          title={isAuto ? 'AI controls this character in battle' : 'You control this character manually in battle'}
                          className={cn(
                            'flex h-7 items-center gap-1 border px-2 text-[10px] transition-colors cursor-pointer',
                            isAuto
                              ? 'border-accent/60 bg-accent/12 text-accent'
                              : 'border-line/45 tone-panel-60 text-dim hover:text-ink'
                          )}
                        >
                          {isAuto ? <Bot className="h-3 w-3" /> : <User className="h-3 w-3" />}
                          <span>{isAuto ? 'Auto-AI' : 'Manual'}</span>
                        </button>

                        {!isLeader && saveId && (
                          <button
                            type="button"
                            disabled={busySheet === tok.visitor.sheet}
                            onClick={() => void sendToReserve(tok.visitor.sheet, tok.visitor.name)}
                            title="Move companion to Camp Reserve (keeps them recruited without joining combat)"
                            className="ml-auto flex h-7 items-center gap-1 border border-line/45 tone-panel-55 px-2 text-[10px] text-faint hover:border-line-strong hover:text-ink transition-colors cursor-pointer"
                          >
                            <Tent className="h-3 w-3" />
                            <span>To Camp</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* CAMP RESERVE */}
          {reserveMembers.length > 0 && (
            <section className="flex flex-col gap-2 border-t border-line/40 pt-4">
              <div className="flex items-center gap-1.5">
                <Tent className="h-3.5 w-3.5 text-accent" />
                <span className="font-label text-[10px] font-bold caps-8 text-accent">
                  CAMP RESERVE ({reserveMembers.length})
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {reserveMembers.map((tok) => (
                  <div
                    key={tok.visitor.sheet}
                    className="flex items-center gap-2.5 border border-line/45 tone-well-55 p-2.5"
                  >
                    <SheetPortrait image={tok.visitor.image ?? null} className="h-10 w-10 shrink-0 border border-line/50" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-bold text-ink">{showName(tok.visitor.name)}</div>
                      <div className="truncate text-[10px] text-faint">Resting at camp</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busySheet === tok.visitor.sheet}
                        onClick={() => void bringIntoSquad(tok.visitor.sheet, tok.visitor.name)}
                        className="flex h-7 items-center gap-1 border border-tint-cyan/60 bg-tint-cyan/12 px-2 text-[10px] font-bold text-tint-cyan hover:bg-tint-cyan hover:text-on-accent transition-colors cursor-pointer"
                      >
                        <UserPlus className="h-3 w-3" />
                        <span>Add</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReserveIds(reserveIds.filter((id) => id !== tok.visitor.sheet))}
                        title="Dismiss from Camp Reserve"
                        className="flex h-7 w-7 items-center justify-center border border-line/40 tone-panel-55 text-faint hover:border-alert hover:text-alert cursor-pointer"
                      >
                        <UserMinus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* NEARBY CHARACTERS & UNIVERSAL RECRUITMENT */}
          {recruitableNearby.length > 0 && saveId && (
            <section className="flex flex-col gap-2 border-t border-line/40 pt-4">
              <div className="flex items-center justify-between">
                <span className="font-label text-[10px] font-bold caps-8 text-dim">
                  OTHERS ON THIS MAP · RECRUIT OR SPEAK ({recruitableNearby.length})
                </span>
                <span className="text-[10px] text-faint">Anyone can join your story</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {recruitableNearby.map(({ token: tok, feet }) => (
                  <div
                    key={tok.visitor.sheet}
                    className="flex items-center gap-2.5 border border-line/40 tone-well-45 p-2.5 hover:border-line-strong transition-colors"
                  >
                    <SheetPortrait image={tok.visitor.image ?? null} className="h-9 w-9 shrink-0 border border-line/50" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-semibold text-ink">{showName(tok.visitor.name)}</div>
                      <div className="truncate text-[10px] text-faint">
                        {tok.visitor.faction ? `${tok.visitor.faction} · ` : ''}
                        {feet} ft away
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          openConversation(tok.visitor.sheet, tok.visitor.name)
                        }}
                        title={`Speak with ${showName(tok.visitor.name)}`}
                        className="flex h-7 w-7 items-center justify-center border border-line/50 tone-panel-65 text-dim hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <MessageCircle className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busySheet === tok.visitor.sheet}
                        onClick={() => void bringIntoSquad(tok.visitor.sheet, tok.visitor.name)}
                        title={`Recruit ${showName(tok.visitor.name)} into your active squad`}
                        className="flex h-7 items-center gap-1 border border-accent/55 bg-accent/10 px-2 text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
                      >
                        <UserPlus className="h-3 w-3" />
                        <span>Recruit</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
