import { TriangleAlert } from 'lucide-react'
import { Button } from '../ui'
import type { ToolFix } from './toolRegistry'

/** On the canvas under the tool bar: why the active tool can't do its job yet, and the action that fixes it. */
export function ToolNotice({ notice, fix }: { notice: string; fix: ToolFix | null }) {
  return (
    <div className="shell-slate pointer-events-auto absolute left-1/2 top-full z-10 mt-2 flex -translate-x-1/2 items-center gap-2 border-l-2 border-l-warn px-2.5 py-1.5 shadow-panel">
      <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warn" />
      <span className="whitespace-nowrap font-ui text-[11px] text-ink">{notice}</span>
      {fix && (
        <Button size="sm" onClick={fix.run}>
          {fix.label}
        </Button>
      )}
    </div>
  )
}
