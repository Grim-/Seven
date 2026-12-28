import type { MouseEvent, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../../lib/cn'

/** A folding part of the layer list: its header (icon, name, count, right-click menu; `pinned` stays at the top while it scrolls) and what it holds. */
export function OutlineSection({ icon, title, count, open, onFold, onMenu, aside, strong = false, pinned = false, children }: { icon: ReactNode; title: string; count?: number; open: boolean; onFold: () => void; onMenu?: (e: MouseEvent) => void; aside?: ReactNode; strong?: boolean; pinned?: boolean; children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col">
      <div
        role="button"
        tabIndex={0}
        onClick={onFold}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onFold()}
        onContextMenu={
          onMenu
            ? (e) => {
                e.preventDefault()
                e.stopPropagation()
                onMenu(e)
              }
            : undefined
        }
        className={cn(
          'flex h-7 cursor-pointer items-center gap-1.5 border-b border-line/30 px-1.5 select-none tone-panel-90 hover:text-ink',
          strong ? 'text-ink' : 'text-dim',
          pinned && 'sticky top-0 z-[1]'
        )}
      >
        <ChevronRight className={cn('h-3 w-3 shrink-0 text-accent transition-transform', open && 'rotate-90')} />
        <span className="grid h-4 w-4 shrink-0 place-items-center">{icon}</span>
        <span className={cn('min-w-0 flex-1 truncate font-label caps-5', strong ? 'text-[11px] font-bold' : 'text-[10px]')}>{title}</span>
        {aside}
        {count !== undefined && <span className="shrink-0 font-data text-[10px] text-faint">{count}</span>}
      </div>
      {open && <div className="flex flex-col">{children}</div>}
    </div>
  )
}
