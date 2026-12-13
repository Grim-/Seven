import { useEffect, useState } from 'react'
import { Anchor, FastForward, Hourglass, Sailboat } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { useVoyage } from './useVoyage'

const SLATE_BUTTON = 'shell-slate flex items-center gap-1.5 px-2.5 py-1 font-ui text-[12px] text-dim hover:text-ink cursor-pointer'
const AUTO_MS = 2500

export function VoyageBar({ world, mapId, deckWalk, offsetRight = false }: { deckWalk: number; world: string | null; mapId: string | null; offsetRight?: boolean }) {
  const { view, sail, advance, disembark } = useVoyage(world, mapId)
  const [auto, setAuto] = useState(false)
  const underWay = Boolean(view?.hours)

  useEffect(() => setAuto(false), [deckWalk, mapId, view?.voyage.vessel, underWay])

  useEffect(() => {
    if (!auto || !underWay) return
    let stopped = false
    const tick = async () => {
      const more = await advance()
      if (stopped) return
      if (more) id = window.setTimeout(tick, AUTO_MS)
      else setAuto(false)
    }
    let id = window.setTimeout(tick, AUTO_MS)
    return () => {
      stopped = true
      window.clearTimeout(id)
    }
  }, [auto, underWay, advance, deckWalk])

  if (!view) return null
  const { voyage, hours } = view
  const last = voyage.log.at(-1) ?? ''

  return (
    <div
      data-canvas-ui
      className={cn('pointer-events-auto absolute top-16 z-20 flex w-[19rem] flex-col gap-2 p-2.5 shell-slate select-none', offsetRight ? 'right-[360px]' : 'right-3')}
    >
      <div className="flex items-center gap-2">
        <Sailboat className="h-4 w-4 text-accent" />
        <span className="min-w-0 flex-1 truncate font-display text-[14px] font-semibold text-ink">{voyage.name}</span>
        {hours && <span className="font-data text-[11px] text-tint-cyan">{Math.round(hours.done)}/{Math.max(1, Math.round(hours.total))} h</span>}
      </div>
      {view.crew.length > 0 && (
        <details className="font-ui text-[12px] text-dim">
          <summary className="cursor-pointer text-ink">Crew · {view.crew.length}</summary>
          <div className="max-h-24 overflow-y-auto">
            {view.crew.map(member => <div key={member.actor}>{member.name}{member.duty && ' · ' + member.duty}</div>)}
          </div>
        </details>
      )}
      {voyage.course && <span className="font-ui text-[12px] text-dim">Bound for {voyage.course.portLabel}</span>}
      {last && <span className="font-ui text-[12px] italic text-faint">{last}</span>}
      <div className="flex flex-wrap gap-1.5">
        {underWay ? (
          <>
            <button type="button" className={SLATE_BUTTON} onClick={() => void advance()}>
              <Hourglass className="h-3.5 w-3.5" />
              Wait
            </button>
            <button type="button" className={cn(SLATE_BUTTON, auto && 'text-accent')} onClick={() => setAuto(!auto)}>
              <FastForward className="h-3.5 w-3.5" />
              {auto ? 'Stop' : 'Sail on'}
            </button>
          </>
        ) : (
          <>
            {view.ports.map((p) => (
              <button key={p.id} type="button" className={SLATE_BUTTON} onClick={() => void sail(p.id)}>
                <Sailboat className="h-3.5 w-3.5" />
                {p.label}
              </button>
            ))}
            {view.canDisembark && (
              <button type="button" className={SLATE_BUTTON} onClick={() => void disembark()}>
                <Anchor className="h-3.5 w-3.5" />
                Go ashore
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
