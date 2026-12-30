import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

/** A compact way to start something new with nothing in it (Blank, from a picture): its icon, name and one line. */
export function StudioStartTile({
  name,
  description,
  icon,
  badge,
  disabled,
  onPick
}: {
  name: string
  description?: string
  icon?: ReactNode
  badge?: string
  disabled?: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      title={description}
      className={cn(
        'group flex min-w-0 cursor-pointer items-center gap-3 border border-line/55 tone-panel-80 p-2 text-left transition-colors hover:border-accent/70 focus-visible:border-accent',
        disabled && 'pointer-events-none opacity-60'
      )}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-line/45 tone-well-60 text-accent [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate font-ui text-[12.5px] font-semibold text-ink group-hover:text-accent">{name}</span>
          {badge && <span className="shrink-0 border border-accent/45 px-1 font-data text-[9px] caps text-accent">{badge}</span>}
        </span>
        {description && <span className="truncate font-ui text-[11px] text-dim">{description}</span>}
      </span>
    </button>
  )
}
