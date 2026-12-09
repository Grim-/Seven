import { useRef, useState } from 'react'
import { Workflow } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { FloatLayer } from '../../ui'
import { RunsPanel } from './RunsPanel'
import { useStoryboardRuns } from './useStoryboardRuns'

/** Taskbar button beside the theme and atmosphere switchers: lists running storyboards to finish or cancel. */
export function RunsButton() {
  const runs = useStoryboardRuns()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  return (
    <div ref={box} className="relative flex items-center">
      <button
        type="button"
        title={runs.length ? `${runs.length} storyboard${runs.length === 1 ? '' : 's'} running` : 'Running storyboards'}
        onClick={() => setOpen(!open)}
        className={cn('relative flex h-6 w-6 items-center justify-center', open || runs.length ? 'text-accent' : 'text-dim hover:text-accent')}
      >
        <Workflow className="h-3.5 w-3.5" />
        {runs.length > 0 && (
          <span className="absolute -right-1 -top-1 min-w-3 border border-accent/60 bg-accent/20 px-0.5 font-data text-[8.5px] leading-[11px] text-accent">{runs.length}</span>
        )}
      </button>
      {open && (
        <FloatLayer
          anchor={box}
          onClose={() => setOpen(false)}
          side="top"
          align="end"
          className="overflow-hidden border border-line/60 tone-bg-95 shadow-[0_0_32px_color-mix(in_srgb,var(--color-shade)_70%,transparent)] backdrop-blur-[var(--panel-blur)]"
        >
          <RunsPanel />
        </FloatLayer>
      )}
    </div>
  )
}
