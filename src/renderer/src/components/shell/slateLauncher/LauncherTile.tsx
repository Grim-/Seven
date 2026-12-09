import type { ReactNode } from 'react'
import { cn } from '../../../lib/cn'

/** A big quick-start tile: icon over a title and a one-line hint. */
export function LauncherTile({ icon, title, hint, onClick, accent }: { icon: ReactNode; title: string; hint?: string; onClick: () => void; accent?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group/tile flex min-h-[5.25rem] flex-col items-start gap-1.5 border p-2.5 text-left transition-colors cursor-pointer',
        accent ? 'border-accent/60 bg-accent/10 hover:bg-accent/20' : 'border-line/50 tone-well-50 hover:border-accent/60 hover:bg-accent/5'
      )}
    >
      <span className="flex h-7 w-7 items-center justify-center border border-line/50 tone-panel-60 text-accent [&>svg]:h-4 [&>svg]:w-4 group-hover/tile:border-accent/60">{icon}</span>
      <span className="font-ui text-[12px] font-semibold leading-tight text-ink">{title}</span>
      {hint && <span className="line-clamp-2 font-ui text-[10.5px] leading-snug text-dim">{hint}</span>}
    </button>
  )
}

/** A compact row in a launcher list: icon, title, a faint detail, and an optional trailing badge. */
export function LauncherRow({ icon, title, detail, badge, onClick }: { icon: ReactNode; title: string; detail?: string; badge?: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 items-center gap-2 border border-transparent px-2 py-1.5 text-left transition-colors hover:border-line/50 hover:tone-well-50 cursor-pointer"
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center text-dim [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-ui text-[12px] font-semibold text-ink">{title}</span>
        {detail && <span className="block truncate font-ui text-[10.5px] text-faint">{detail}</span>}
      </span>
      {badge}
    </button>
  )
}
