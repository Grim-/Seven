import { useState } from 'react'
import { BedDouble, Coins, Flame, MapPin, Moon, ShieldCheck, Sparkles, X } from 'lucide-react'
import { recordHealth } from '@shared/game/components'
import type { Catalog } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import type { MapToken } from '../../maps/TokenLayer'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useEscapeLayer } from '../../../lib/escape'
import { cn } from '../../../lib/cn'
import { toast } from '../../../store/toasts'
import { SheetPortrait } from '../../data/SheetPortrait'
import { usePlayMode, type RestModalPayload } from '../state/playModeStore'

export function RestModal({
  world,
  save,
  mapId,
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
  placeKey: string | null
  partyIds: string[]
  tokens: MapToken[]
  catalog: Catalog | null
  payload: RestModalPayload
  onClose: () => void
}) {
  const [busy, setBusy] = useState<'short' | 'long' | null>(null)
  const showEventBanner = usePlayMode((s) => s.showEventBanner)
  useEscapeLayer(true, onClose)

  const partySet = new Set(partyIds)
  const partyTokens = tokens.filter((t) => t.visitor.source !== 'creature' && partySet.has(t.visitor.sheet))
  const partySheets = partyTokens.map((t) => t.visitor.sheet)
  const leaderAt = partyTokens[0]?.at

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
        at: payload.at ?? leaderAt,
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
      } else {
        toast.success(kind === 'long' ? 'Long Rest' : 'Short Rest', res.message)
      }
      onClose()
    } catch (err) {
      failed(`Could not take a ${kind} rest`)(err)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-scrim/65 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex w-[460px] max-w-[94vw] flex-col border border-line/70 tone-panel-95 font-ui shadow-2xl">
        <header className="flex items-center justify-between border-b border-line/50 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-accent/60 bg-accent/15 text-accent">
              <BedDouble className="h-4 w-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
                {payload.safe ? 'SAFE REST POINT' : 'FIELD CAMP'}
              </span>
              <span className="truncate text-[14px] font-bold text-ink">{payload.label}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center border border-line/40 text-dim hover:border-line hover:text-ink cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </header>

        <div className="flex flex-col gap-3 p-4">
          {/* Party vitals snapshot */}
          {partyTokens.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[9.5px] font-bold caps-8 text-faint">PARTY STATUS</span>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {partyTokens.map((t) => {
                  const hp = recordHealth(t.visitor.game, catalog)
                  const cur = hp?.cur ?? 0
                  const max = Math.max(1, hp?.max ?? 1)
                  const pct = Math.max(0, Math.min(100, Math.round((cur / max) * 100)))
                  return (
                    <div key={t.visitor.sheet} className="flex items-center gap-2 border border-line/40 tone-well-60 p-1.5">
                      <SheetPortrait image={t.visitor.image ?? null} className="h-7 w-7 shrink-0 border border-line/50" />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="truncate font-semibold text-ink">{t.visitor.name}</span>
                          <span className={cn('font-data text-[10px] font-bold', cur <= 0 ? 'text-alert' : 'text-dim')}>
                            {cur}/{max}
                          </span>
                        </div>
                        <div className="h-1 w-full tone-panel-80">
                          <div
                            className={cn('h-full', cur <= 0 ? 'bg-alert' : pct < 40 ? 'bg-accent' : 'bg-ok')}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Safe rest point perks */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
            {payload.safe && (
              <span className="flex items-center gap-1 border border-ok/40 bg-ok/10 px-2 py-0.5 text-ok">
                <ShieldCheck className="h-3 w-3" />
                <span>Safe — No Ambush</span>
              </span>
            )}
            {payload.setsRespawn && payload.allowLong && (
              <span className="flex items-center gap-1 border border-tint-cyan/40 bg-tint-cyan/10 px-2 py-0.5 text-tint-cyan">
                <MapPin className="h-3 w-3" />
                <span>Sets Respawn Point</span>
              </span>
            )}
            {payload.safe && payload.wellRestedBuff && payload.allowLong && (
              <span className="flex items-center gap-1 border border-accent/40 bg-accent/10 px-2 py-0.5 text-accent">
                <Sparkles className="h-3 w-3" />
                <span>Well Rested Buff</span>
              </span>
            )}
            {payload.costGold > 0 && payload.allowLong && (
              <span className="flex items-center gap-1 border border-tint-amber/40 bg-tint-amber/10 px-2 py-0.5 text-tint-amber-ink">
                <Coins className="h-3 w-3" />
                <span>{payload.costGold} GP</span>
              </span>
            )}
          </div>

          {!save && (
            <p className="text-[11px] text-alert">No active save found for {world}.</p>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line/50 tone-well-40 px-4 py-3">
          {payload.allowShort && (
            <button
              type="button"
              disabled={!save || busy !== null}
              onClick={() => void handleRest('short')}
              className="flex h-8 items-center gap-1.5 border border-line/60 tone-panel-80 px-3 text-[11.5px] font-semibold text-ink hover:border-accent hover:text-accent disabled:opacity-45 cursor-pointer"
            >
              <Flame className="h-3.5 w-3.5 text-tint-amber-ink" />
              <span>{busy === 'short' ? 'Resting…' : 'Short Rest'}</span>
            </button>
          )}
          {payload.allowLong && (
            <button
              type="button"
              disabled={!save || busy !== null}
              onClick={() => void handleRest('long')}
              className="flex h-8 items-center gap-1.5 border border-accent bg-accent px-3.5 text-[11.5px] font-bold text-on-accent hover:opacity-90 disabled:opacity-45 cursor-pointer"
            >
              <Moon className="h-3.5 w-3.5" />
              <span>
                {busy === 'long'
                  ? 'Sleeping…'
                  : payload.costGold > 0
                    ? `Long Rest (${payload.costGold} GP)`
                    : 'Long Rest'}
              </span>
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
