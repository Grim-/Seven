import type { ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { InfoTip } from '../../ui'
import { cn } from '../../../lib/cn'

export function InspectorSection({
  title,
  hint,
  actions,
  children,
  className
}: {
  title: string
  hint?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      data-inspector-section
      className={cn('flex min-w-0 flex-col gap-1.5 border-b border-line/25 pb-2.5 last:border-b-0', className)}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="font-label text-[10px] font-semibold caps-12 text-dim">{title}</span>
          <InfoTip title={title} text={hint} />
        </span>
        {actions && <span className="flex shrink-0 items-center gap-1.5">{actions}</span>}
      </header>
      <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
    </section>
  )
}

export function PropRow({
  label,
  hint,
  changed = false,
  onReset,
  stack = false,
  children,
  className
}: {
  label: string
  hint?: string
  changed?: boolean
  onReset?: () => void
  stack?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div
      data-setting={label}
      data-changed={changed}
      className={cn(
        'min-w-0',
        stack
          ? 'flex flex-col gap-1 py-0.5'
          : 'grid min-h-7 grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-x-2',
        changed && 'border-l-2 border-l-accent pl-1.5',
        className
      )}
    >
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate font-ui text-[11.5px] text-ink/90" title={label}>
          {label}
        </span>
        <InfoTip title={label} text={hint} />
        {changed && onReset && (
          <button
            type="button"
            title={`Reset ${label}`}
            onClick={onReset}
            className="flex h-4 w-4 shrink-0 items-center justify-center text-dim hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">{children}</span>
    </div>
  )
}
