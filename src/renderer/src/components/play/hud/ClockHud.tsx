import { Hourglass } from 'lucide-react'
import type { ClockView } from '../../../game/explore/WorldClock'
import type { ClockControls } from '../../worlds/PlayStage'
import { Eyebrow, Popover } from '../../ui'
import { cn } from '../../../lib/cn'

function SkyArc({ dayPart }: { dayPart: number }) {
  const day = dayPart >= 0.25 && dayPart < 0.75
  const t = day ? (dayPart - 0.25) / 0.5 : (((dayPart - 0.75 + 1) % 1) / 0.5)
  const angle = Math.PI * (1 - t)
  const x = 36 + 28 * Math.cos(angle)
  const y = 32 - 28 * Math.sin(angle)
  return (
    <svg width="62" height="32" viewBox="0 0 72 38" role="img" aria-label={day ? 'Day' : 'Night'}>
      <path d="M8 32 A28 28 0 0 1 64 32" fill="none" stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="2 3" opacity="0.7" />
      <line x1="4" y1="32" x2="68" y2="32" stroke="var(--color-faint)" strokeWidth="1" opacity="0.5" />
      <circle cx={x} cy={y} r="7.5" fill={day ? 'var(--color-accent)' : 'var(--color-cyan)'} opacity="0.22" />
      <circle cx={x} cy={y} r="4.5" fill={day ? 'var(--color-accent)' : 'var(--color-cyan)'} />
    </svg>
  )
}

const two = (n: number) => String(n).padStart(2, '0')

/**
 * Frameless sculpted Celestial Sun/Moon Arc Dial floating cleanly in the upper-right of Play View.
 */
export function ClockHud({
  view,
  controls,
  offsetRight = false
}: {
  view: ClockView
  controls: ClockControls | null
  offsetRight?: boolean
}) {
  const { calendar } = view
  const waits = [
    { label: '1 round', seconds: view.roundSeconds },
    { label: '10 min', seconds: view.hourSeconds / 6 },
    { label: '1 hour', seconds: view.hourSeconds },
    { label: 'Until dawn', seconds: view.toDawn }
  ]

  return (
    <div
      data-canvas-ui
      className={cn(
        'pointer-events-auto absolute top-3 z-20 flex items-center gap-2 px-2 py-1 drop-shadow-[0_4px_14px_color-mix(in_srgb,var(--color-shade)_95%,transparent)] transition-all duration-300 ease-out select-none',
        offsetRight ? 'right-[360px]' : 'right-3'
      )}
    >
      <div className="flex items-center gap-2" title={view.label}>
        <SkyArc dayPart={view.dayPart} />
        <div className="flex flex-col leading-none">
          <span className="font-display text-[11px] font-semibold text-accent/90 drop-shadow">
            Day {calendar.day}
          </span>
          <span className="mt-0.5 font-display text-[17px] font-bold tracking-tight text-ink drop-shadow">
            {two(calendar.hour)}:{two(calendar.minute)}
          </span>
        </div>
      </div>

      <div className={cn(!controls && 'opacity-35')}>
        <Popover
          title="Pass Time"
          disabled={!controls}
          triggerClassName="shell-slate flex h-8 w-8 items-center justify-center p-0 text-dim hover:text-accent cursor-pointer"
          trigger={<Hourglass className="h-3.5 w-3.5" />}
          className="notch-sm flex flex-col gap-2.5 p-3"
        >
          {(close) => (
            <>
              <Eyebrow>Pass Time</Eyebrow>
              <div className="flex flex-wrap gap-1.5">
                {waits.map((w) => (
                  <button
                    key={w.label}
                    type="button"
                    onClick={() => {
                      controls?.pass(w.seconds, 'wait')
                      close()
                    }}
                    className="shell-slate px-2.5 py-1 font-ui text-[12px] text-dim hover:text-ink cursor-pointer"
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </Popover>
      </div>
    </div>
  )
}
