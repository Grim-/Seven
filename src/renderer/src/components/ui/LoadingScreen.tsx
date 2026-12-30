import type { ReactNode } from 'react'
import { Check, LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'
import { SegmentBar } from './Meter'

export interface LoadStep {
  label: string
  done: boolean
  detail?: string
}

export function LoadingScreen({
  title,
  heading,
  steps,
  progress,
  actions,
  className
}: {
  title: string
  /** Optional override for the header line (defaults to `Loading ${title}`). */
  heading?: string
  steps: LoadStep[]
  /** Optional overall progress (0–1, or null for indeterminate) rendered as a segmented bar. */
  progress?: number | null
  /** Optional footer actions (e.g. Stop / Cancel button for heavy cancellable work). */
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex min-h-0 flex-1 items-center justify-center p-6', className)}>
      <div className="notch-sm flex w-80 flex-col gap-2.5 border border-line/50 tone-panel-85 p-4 shadow-lg backdrop-blur-sm">
        <div className="font-label text-[11px] caps-16 text-accent">
          {heading ?? `Loading ${title}`}
        </div>
        {progress !== undefined && <SegmentBar value={progress} />}
        <div className="flex flex-col gap-1.5">
          {steps.map((s) => (
            <div key={s.label} className="flex items-center gap-2 font-ui text-[11.5px]">
              {s.done ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-ok" />
              ) : (
                <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-secondary-ink" />
              )}
              <span className={cn('min-w-0 truncate', s.done ? 'text-dim' : 'text-ink')}>{s.label}</span>
              {s.detail && <span className="ml-auto shrink-0 font-data text-[10.5px] tabular-nums text-faint">{s.detail}</span>}
            </div>
          ))}
        </div>
        {actions && <div className="flex items-center justify-end gap-2 border-t border-line/35 pt-2">{actions}</div>}
      </div>
    </div>
  )
}
