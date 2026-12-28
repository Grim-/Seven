import type { CSSProperties } from 'react'
import { cn } from '../../../lib/cn'

/** A drawn ink stroke of how far something got (0–1), wandering along while it can't count (`value` null): Play's progress mark. */
export function InkStroke({ value, className }: { value: number | null; className?: string }) {
  const done = value === null ? undefined : ({ '--done': Math.max(0, Math.min(1, value)) } as CSSProperties)
  return (
    <div className={cn('ink-stroke', className)} data-loop={value === null} style={done} role="progressbar" aria-valuemin={0} aria-valuemax={1} aria-valuenow={value ?? undefined}>
      <i />
    </div>
  )
}
