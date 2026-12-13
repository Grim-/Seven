import type { MouseEvent } from 'react'
import { cn } from '../../lib/cn'

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  marked = [],
  onMenu,
  wrap = false
}: {
  value: T
  options: { value: T; label: string; hint?: string }[]
  onChange: (v: T) => void
  marked?: T[]
  onMenu?: (e: MouseEvent, v: T) => void
  wrap?: boolean
}) {
  return (
    <div className={cn('inline-flex border border-line/60', wrap && 'flex-wrap')}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.hint}
          onClick={() => o.value !== value && onChange(o.value)}
          onContextMenu={onMenu ? (e) => onMenu(e, o.value) : undefined}
          className={cn(
            'whitespace-nowrap px-2.5 py-1 text-[11.5px] leading-tight transition-colors cursor-pointer',
            o.value === value ? 'bg-accent/15 text-ink shadow-[inset_0_-2px_0_var(--color-accent)]' : 'text-dim hover:bg-ink/[0.04] hover:text-ink'
          )}
        >
          {o.label}
          {marked.includes(o.value) && <span className="ml-1 text-accent">•</span>}
        </button>
      ))}
    </div>
  )
}
