import { useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  Coins,
  Flame,
  MapPin,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react'
import { recordHealth, resourcesOf } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { showName } from '@shared/ids'
import type { MapToken } from '../../maps/TokenLayer'
import { ShellFace } from '../../ui'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useEscapeLayer } from '../../../lib/escape'
import { toast } from '../../../store/toasts'
import { useDialogue } from '../dialogue/dialogueStore'
import { PARTY_CIRCLE_SPEAKER } from './PlayerChatOverlay'
import { usePlayMode, type RestModalPayload } from '../state/playModeStore'
import { CharacterStandee, StageBackdrop, openArtMenu, persistPlaceBackdrop } from '../stageVisuals'

/**
 * Full-Viewport Illustrated Campfire & Inn Sleep Stage.
 * Replaces the cramped dark modal dialog with a living nighttime scene where your party
 * gathers around the fire (click anyone to talk before sleeping) and chooses between
 * physical `ShellFace` Short Rest & Long Rest story cards.
 */
export function RestModal({
  world,
  save,
  mapId,
  space,
  placeKey,
  partyIds,
  tokens,
  catalog,
  payload,
  onClose
}: {
  world: string
  save: GameSave | null
  mapId: string
  /** The map layer on the stage (where the party's tokens and the rest's spot are). */
  space: string | null
  placeKey: string | null
  partyIds: string[]
  tokens: MapToken[]
  catalog: Catalog | null
  payload: RestModalPayload
  onClose: () => void
}) {
  const [busy, setBusy] = useState<'short' | 'long' | null>(null)
  const [campBackdrop, setCampBackdrop] = useState<string | null>(null)
  const showEventBanner = usePlayMode((s) => s.showEventBanner)
  const openConversation = useDialogue((s) => s.openConversation)
  useEscapeLayer(true, onClose)

  const partySet = new Set(partyIds)
  const partyTokens = tokens.filter((t) => t.visitor.source !== 'creature' && partySet.has(t.visitor.sheet))
  const partySheets = partyTokens.map((t) => t.visitor.sheet)
  const restAt = payload.at ?? partyTokens[0]?.at

  const handleRest = async (kind: 'short' | 'long') => {
    if (!save || busy) return
    setBusy(kind)
    try {
      const res = await engine('saves.rest', {
        id: save.id,
        kind,
        sheets: partySheets.length ? partySheets : partyIds,
        safe: payload.safe,
        setRespawn: kind === 'long' && payload.setsRespawn,
        label: payload.label,
        map: payload.map || mapId,
        placeKey: payload.placeKey !== undefined ? payload.placeKey : placeKey,
        spot: restAt && space ? { map: payload.map || mapId, layer: space, at: restAt } : undefined,
        costGold: kind === 'long' ? payload.costGold : 0,
        wellRestedBuff: kind === 'long' ? payload.wellRestedBuff : ''
      })
      if (res.ambushed) {
        toast.error('Camp Ambush!', res.message)
        if (res.ambushEventId) {
          showEventBanner({
            eventId: res.ambushEventId,
            title: res.ambushEventTitle || 'Camp Ambush',
            premise: res.message,
            isAmbush: true
          })
        }
      } else if (res.interrupted) {
        toast.info('Rest interrupted', res.message)
      } else {
        toast.success(kind === 'long' ? 'Slept Until Dawn' : 'Short Rest', res.message)
      }
      onClose()
    } catch (err) {
      failed(`Could not take a ${kind} rest`)(err)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="pointer-events-auto absolute inset-0 z-50 flex flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* 1. FULL-BLEED NIGHTTIME CAMPFIRE / INN ATMOSPHERE */}
      <StageBackdrop
        backdropImage={campBackdrop}
        ambientImage={partyTokens[0]?.visitor.image ?? null}
        dayPhase={payload.safe ? 'dusk' : 'night'}
        darken="medium"
      />

      {/* Warm campfire ember glow rising from the bottom center */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 42% at 32% 92%, color-mix(in srgb, var(--color-accent) 26%, transparent), transparent 72%)'
        }}
      />

      {/* 2. TOP HEADER */}
      <header className="relative z-20 flex shrink-0 items-start justify-between gap-4 px-7 pt-5 select-none">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {payload.safe ? (
              <span className="inline-flex items-center gap-1.5 text-ok">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Safe Shelter · No Ambush Risk</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-tint-amber-ink">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Wilderness Camp · Watch for Encounters</span>
              </span>
            )}
          </div>
          <h1 className="font-display text-[32px] font-bold leading-tight text-ink drop-shadow">
            {payload.label}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: payload.safe ? 'Inn Room Art' : 'Campfire Scene Art',
                currentImage: campBackdrop,
                prompt: payload.safe
                  ? `Cozy painted fantasy RPG inn room and hearth at dusk for "${payload.label}", warm lantern glow, wooden rafters, peaceful haven, painterly illustration, no text`
                  : `Atmospheric painted fantasy RPG wilderness campsite at night for "${payload.label}", crackling campfire embers, starry sky, warm firelight casting dramatic shadows, painterly illustration, no text`,
                onPicked: async (assetId) => {
                  setCampBackdrop(assetId)
                  if (placeKey) await persistPlaceBackdrop(world, placeKey, assetId)
                }
              })
            }
            title="Generate or pick painted camp / inn artwork"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span className="hidden sm:inline">Camp Art</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Return to map [Esc]"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3.5 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        </div>
      </header>

      {/* 3. MAIN STAGE: GATHERED PARTY AROUND THE FIRE (LEFT) + PHYSICAL REST CARDS (RIGHT) */}
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-hidden px-7 pb-6 pt-3 lg:grid-cols-[minmax(0,1.1fr)_480px]">
        {/* LEFT: PARTY STANDING AROUND THE CAMPFIRE — CLICK ANYONE TO TALK TONIGHT */}
        <div className="flex min-h-0 flex-col justify-between">
          <div className="flex min-h-0 flex-1 items-end justify-center gap-3 overflow-hidden pt-2">
            {partyTokens.map((t) => {
              const hp = recordHealth(t.visitor.game, catalog)
              const cur = hp?.cur ?? 0
              const max = Math.max(1, hp?.max ?? 1)
              const extras =
                t.visitor.game && catalog
                  ? resourcesOf(GameEntity.fromRecord(t.visitor.game, catalog)).filter(
                      (r) => r.stat.toLowerCase() !== 'health' && r.stat.toLowerCase() !== 'hp'
                    )
                  : []
              const name = showName(t.visitor.name)

              return (
                <button
                  key={t.visitor.sheet}
                  type="button"
                  onClick={() => {
                    onClose()
                    openConversation(t.visitor.sheet, t.visitor.name)
                  }}
                  title={`Talk with ${name} before resting`}
                  className="group relative flex h-full max-w-[210px] flex-1 flex-col justify-end overflow-hidden text-left transition-transform duration-300 hover:-translate-y-2 cursor-pointer"
                >
                  <div className="absolute inset-0">
                    <CharacterStandee
                      image={t.visitor.image ?? null}
                      name={name}
                      fallen={cur <= 0}
                      align="center"
                    />
                  </div>
                  <div className="relative z-20 flex flex-col gap-0.5 bg-gradient-to-t from-bg via-bg/80 to-transparent px-3 pb-3 pt-10">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-display text-[15px] font-bold text-ink group-hover:text-accent">
                        {name}
                      </span>
                      <MessageCircle className="h-3.5 w-3.5 shrink-0 text-accent opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                    <span className="font-data text-[10.5px] text-dim">
                      HP {cur}/{max}
                      {cur < max && <span className="text-ok"> → {max}</span>}
                    </span>
                    {extras.slice(0, 2).map((r) => (
                      <span key={r.stat} className="font-data text-[9.5px] text-faint">
                        {r.label} {Math.round(r.current)}/{Math.round(r.max)}
                      </span>
                    ))}
                  </div>
                </button>
              )
            })}
          </div>

          {/* CAMPFIRE CONVERSATION HOOK */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line/20 pt-3">
            <p className="font-body text-[13.5px] italic text-dim">
              {partyTokens.length > 1
                ? 'Click any companion to share a quiet word before sleep, or gather the whole party.'
                : 'Take stock of the day, prepare your spells, and decide when to break camp.'}
            </p>
            <button
              type="button"
              onClick={() => {
                onClose()
                openConversation(PARTY_CIRCLE_SPEAKER, 'Party Circle')
              }}
              className="shell-slate inline-flex h-8 shrink-0 items-center gap-2 border-l-2 border-l-tint-cyan px-3.5 font-display text-[12px] font-bold text-tint-cyan hover:bg-tint-cyan hover:text-on-accent cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Talk Around the Fire</span>
            </button>
          </div>
        </div>

        {/* RIGHT: TWO PHYSICAL SHELLFACE REST CARDS */}
        <div className="flex flex-col justify-center gap-4">
          {!save && (
            <p className="text-[12px] text-alert">No active save found for {world}.</p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {payload.allowShort && (
              <div className="flex flex-col gap-2">
                <ShellFace
                  title="Catch Your Breath"
                  tags={['Short Rest']}
                  marks={['~1 Hour']}
                  color="var(--color-accent)"
                  art={
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-accent/25 via-bg/70 to-bg text-accent">
                      <Flame className="h-12 w-12 stroke-[1.35] drop-shadow" />
                    </div>
                  }
                  type="Bind wounds & recover focus"
                  body={
                    <p className="font-body text-[12.5px] leading-relaxed text-dim">
                      Pause to dress wounds, catch your breath, and restore short-rest stamina and abilities before pushing onward.
                    </p>
                  }
                  stats={[
                    { key: 'risk', label: 'Safety', value: payload.safe ? 'Safe' : 'Wild' },
                    { key: 'cost', label: 'Cost', value: 'Free' }
                  ]}
                  className="card-face"
                />
                <button
                  type="button"
                  disabled={!save || busy !== null}
                  onClick={() => void handleRest('short')}
                  className="shell-slate flex h-10 items-center justify-center gap-2 border-l-2 border-l-accent font-display text-[13px] font-bold text-ink shadow-lg transition-all hover:bg-accent hover:text-on-accent disabled:opacity-45 cursor-pointer"
                >
                  <Flame className="h-4 w-4 text-accent" />
                  <span>{busy === 'short' ? 'Resting…' : 'Take Short Rest'}</span>
                </button>
              </div>
            )}

            {payload.allowLong && (
              <div className="flex flex-col gap-2">
                <ShellFace
                  title={payload.safe ? 'Sleep Until Dawn' : 'Make Camp for Night'}
                  tags={['Long Rest']}
                  marks={[payload.costGold > 0 ? `${payload.costGold} GP` : 'Full Restore']}
                  color="var(--color-tint-purple)"
                  art={
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-tint-purple/30 via-bg/70 to-bg text-tint-purple">
                      {payload.safe ? (
                        <BedDouble className="h-12 w-12 stroke-[1.35] drop-shadow" />
                      ) : (
                        <Moon className="h-12 w-12 stroke-[1.35] drop-shadow" />
                      )}
                    </div>
                  }
                  type={payload.safe ? 'Warm hearth & full recovery' : 'Full recovery · sets camp'}
                  body={
                    <div className="flex flex-col gap-1.5 font-body text-[12.5px] leading-relaxed text-dim">
                      <p>Restore all Health, Mana, Stamina, and daily spells as night turns to morning.</p>
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 pt-1 font-ui text-[10.5px]">
                        {payload.setsRespawn && (
                          <span className="inline-flex items-center gap-1 text-tint-cyan">
                            <MapPin className="h-3 w-3" />
                            Respawn point
                          </span>
                        )}
                        {payload.safe && payload.wellRestedBuff && (
                          <span className="inline-flex items-center gap-1 text-accent">
                            <Sparkles className="h-3 w-3" />
                            Well Rested
                          </span>
                        )}
                        {payload.costGold > 0 && (
                          <span className="inline-flex items-center gap-1 text-tint-amber-ink">
                            <Coins className="h-3 w-3" />
                            {payload.costGold} GP
                          </span>
                        )}
                      </div>
                    </div>
                  }
                  stats={[
                    { key: 'risk', label: 'Watch', value: payload.safe ? 'Safe' : 'Ambush Risk' },
                    { key: 'restore', label: 'Vitals', value: '100%' }
                  ]}
                  className="card-face"
                />
                <button
                  type="button"
                  disabled={!save || busy !== null}
                  onClick={() => void handleRest('long')}
                  className="shell-slate flex h-10 items-center justify-center gap-2 border-l-2 border-l-accent bg-accent/20 font-display text-[13px] font-bold text-accent shadow-lg transition-all hover:bg-accent hover:text-on-accent disabled:opacity-45 cursor-pointer"
                >
                  <Moon className="h-4 w-4" />
                  <span>
                    {busy === 'long'
                      ? 'Sleeping…'
                      : payload.costGold > 0
                        ? `Sleep Until Dawn · ${payload.costGold} GP`
                        : 'Sleep Until Dawn'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
