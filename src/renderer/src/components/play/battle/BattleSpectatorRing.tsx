import { useEffect, useMemo, useRef, useState } from 'react'
import type { BattleSpectator, BattleSpectatorSeat } from '@shared/game/state/battle'
import { cn } from '../../../lib/cn'
import { AssetMedia } from '../../pictures/AssetMedia'
import type { StageImpactCue } from './BattleStageTypes'

interface ActiveCallout {
  spectatorId: string
  text: string
  tone: 'crit' | 'death' | 'heal' | 'damage'
}

const DEFAULT_CHEERS: Record<ActiveCallout['tone'], readonly string[]> = {
  crit: ['WHAT A HIT!', 'DEVASTATING!', 'CROWD GOES WILD!', 'UNREAL STRIKE!'],
  death: ['DOWN THEY GO!', 'KNOCKOUT!', 'FINISHED!', 'THE ARENA ROARS!'],
  heal: ['BACK IN THE FIGHT!', 'HOLD THE LINE!', 'SECOND WIND!'],
  damage: ['PRESS THE ADVANTAGE!', 'KEEP SWINGING!', 'WATCH THE FLANK!']
}

function pickLine(spectator: BattleSpectator, tone: ActiveCallout['tone'], seed: number): string {
  if (spectator.cheers?.length && (seed % 3 !== 0)) {
    return spectator.cheers[seed % spectator.cheers.length]
  }
  const list = DEFAULT_CHEERS[tone]
  return list[seed % list.length]
}

function SpectatorToken({
  spectator,
  callout,
  seat
}: {
  spectator: BattleSpectator
  callout: ActiveCallout | null
  seat: BattleSpectatorSeat
}) {
  const initials = spectator.name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const bubblePos =
    seat === 'north'
      ? 'top-full mt-1.5 left-1/2 -translate-x-1/2'
      : seat === 'south'
        ? 'bottom-full mb-1.5 left-1/2 -translate-x-1/2'
        : seat === 'west'
          ? 'left-full ml-1.5 top-1/2 -translate-y-1/2'
          : 'right-full mr-1.5 top-1/2 -translate-y-1/2'

  const bubbleTone =
    callout?.tone === 'crit'
      ? 'border-accent/80 text-accent'
      : callout?.tone === 'death'
        ? 'border-alert/80 text-alert'
        : callout?.tone === 'heal'
          ? 'border-tint-emerald/80 text-tint-emerald'
          : 'border-line-strong/80 text-ink'

  return (
    <div className="relative flex flex-col items-center gap-0.5">
      <div
        className={cn(
          'relative h-8 w-8 overflow-hidden border transition-transform duration-300',
          callout
            ? 'scale-110 border-accent bg-panel shadow-lg'
            : 'border-line/70 bg-panel/85 opacity-85'
        )}
      >
        {spectator.image ? (
          <AssetMedia id={spectator.image} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-label text-[9.5px] font-bold text-dim">
            {initials || '?'}
          </div>
        )}
      </div>
      <span className="max-w-[72px] truncate border border-line/40 tone-panel-85 px-1 py-px font-label text-[8px] font-semibold text-dim">
        {spectator.name}
      </span>
      {callout && (
        <div
          className={cn(
            'absolute z-30 whitespace-nowrap border tone-panel-95 px-2 py-0.5 font-label text-[9.5px] font-bold uppercase tracking-wide shadow-xl',
            bubblePos,
            bubbleTone
          )}
        >
          {callout.text}
        </div>
      )}
    </div>
  )
}

/**
 * Perimeter spectator stands for procedural Arena Battles.
 * Strictly `pointer-events-none` so spectators never intercept combatant clicks.
 */
export function BattleSpectatorRing({
  spectators,
  activeCues
}: {
  spectators: readonly BattleSpectator[]
  activeCues: readonly StageImpactCue[]
}) {
  const [callouts, setCallouts] = useState<ActiveCallout[]>([])
  const lastCueIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!spectators.length || !activeCues.length) return
    const latest = activeCues[activeCues.length - 1]
    if (!latest || latest.id === lastCueIdRef.current) return
    if (latest.kind !== 'damage' && latest.kind !== 'heal' && latest.kind !== 'death') return
    lastCueIdRef.current = latest.id

    const tone: ActiveCallout['tone'] =
      latest.kind === 'death'
        ? 'death'
        : latest.crit
          ? 'crit'
          : latest.kind === 'heal'
            ? 'heal'
            : 'damage'

    // For normal hits, only react ~45% of the time so callouts feel punchy rather than noisy
    const hash = latest.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    if (tone === 'damage' && hash % 2 !== 0) return

    const count = tone === 'crit' || tone === 'death' ? Math.min(2, spectators.length) : 1
    const picked: ActiveCallout[] = []
    for (let i = 0; i < count; i++) {
      const spec = spectators[(hash + i * 3) % spectators.length]
      if (!spec || picked.some((p) => p.spectatorId === spec.id)) continue
      picked.push({
        spectatorId: spec.id,
        text: pickLine(spec, tone, hash + i),
        tone
      })
    }
    if (!picked.length) return
    setCallouts(picked)
    const timer = window.setTimeout(() => setCallouts([]), 2400)
    return () => window.clearTimeout(timer)
  }, [activeCues, spectators])

  const bySeat = useMemo(() => {
    const groups: Record<BattleSpectatorSeat, BattleSpectator[]> = {
      north: [],
      south: [],
      east: [],
      west: []
    }
    for (const s of spectators) groups[s.seat].push(s)
    return groups
  }, [spectators])

  if (!spectators.length) return null

  const calloutFor = (id: string) => callouts.find((c) => c.spectatorId === id) ?? null

  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
      {bySeat.north.length > 0 && (
        <div className="absolute inset-x-16 top-14 flex items-start justify-center gap-6">
          {bySeat.north.map((s) => (
            <SpectatorToken key={s.id} spectator={s} callout={calloutFor(s.id)} seat="north" />
          ))}
        </div>
      )}
      {bySeat.west.length > 0 && (
        <div className="absolute left-3 top-1/2 flex -translate-y-1/2 flex-col items-start gap-4">
          {bySeat.west.map((s) => (
            <SpectatorToken key={s.id} spectator={s} callout={calloutFor(s.id)} seat="west" />
          ))}
        </div>
      )}
      {bySeat.east.length > 0 && (
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 flex-col items-end gap-4">
          {bySeat.east.map((s) => (
            <SpectatorToken key={s.id} spectator={s} callout={calloutFor(s.id)} seat="east" />
          ))}
        </div>
      )}
      {bySeat.south.length > 0 && (
        <div className="absolute inset-x-24 bottom-24 flex items-end justify-center gap-6">
          {bySeat.south.map((s) => (
            <SpectatorToken key={s.id} spectator={s} callout={calloutFor(s.id)} seat="south" />
          ))}
        </div>
      )}
    </div>
  )
}
