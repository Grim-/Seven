import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

export function InspectorSection({
  title,
  icon,
  count,
  badge,
  defaultOpen = false,
  actions,
  children
}: {
  title: string
  icon?: ReactNode
  count?: number | string
  badge?: ReactNode
  defaultOpen?: boolean
  actions?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="flex flex-col border-b border-line/40 last:border-b-0">
      <div className="flex h-7 items-center gap-1 px-2.5 tone-well-40 hover:tone-well-60 transition-colors">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
        >
          <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-accent transition-transform', open && 'rotate-90')} />
          {icon && (
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-dim [&>svg]:h-3.5 [&>svg]:w-3.5">
              {icon}
            </span>
          )}
          <span className="truncate font-label text-[10px] font-bold caps-8 text-dim hover:text-ink">
            {title}
          </span>
          {count !== undefined && count !== 0 && count !== '' && (
            <span className="shrink-0 border border-accent/35 bg-accent/10 px-1 font-data text-[9.5px] text-accent">
              {count}
            </span>
          )}
          {badge}
        </button>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {open && <div className="flex flex-col gap-2 p-2.5">{children}</div>}
    </div>
  )
}
