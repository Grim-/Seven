import { cn } from '../../lib/cn'

/** A count on a taskbar button's corner: top-right in accent, or top-left in alert (`alert`, for problems). */
export function NavBadge({ count, alert = false }: { count: number; alert?: boolean }) {
  return (
    <span
      className={cn(
        'absolute top-2 flex h-3.5 min-w-3.5 items-center justify-center px-0.5 font-data text-[9px] font-bold',
        alert ? 'left-1.5 bg-alert text-ink shadow-[0_0_6px_color-mix(in_srgb,var(--color-alert)_calc(100%*var(--glow)),transparent)]' : 'right-1.5 bg-accent text-on-accent'
      )}
    >
      {count}
    </span>
  )
}
