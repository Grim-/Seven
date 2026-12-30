import { AlertTriangle, CheckCircle2, CircleAlert, Wrench } from 'lucide-react'
import type { PlacedGraphDoc } from '@shared/graphTypes'
import { cn } from '../../../lib/cn'
import type { GraphFix, GraphProblem } from './registry'

/** A graph's problems; clicking one selects its node, its buttons apply the quick fixes. */
export function GraphProblemsPanel<G extends PlacedGraphDoc>({
  problems,
  selectedNodeId,
  onSelectNode,
  onFix
}: {
  problems: readonly GraphProblem<G>[]
  selectedNodeId: string | null
  onSelectNode: (nodeId: string) => void
  onFix: (fix: GraphFix<G>) => void
}) {
  if (!problems.length) {
    return (
      <div className="flex h-full items-center justify-center gap-1.5 p-4 text-[11px] text-dim">
        <CheckCircle2 className="h-3.5 w-3.5 text-ok" />
        The graph has no problems.
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
      {problems.map((p) => {
        const Icon = p.severity === 'error' ? CircleAlert : AlertTriangle
        return (
          <div
            key={p.key}
            onClick={() => p.nodeId && onSelectNode(p.nodeId)}
            className={cn(
              'flex items-start gap-1.5 border px-1.5 py-1 text-[10.5px] leading-snug',
              p.nodeId ? 'cursor-pointer' : '',
              p.nodeId && p.nodeId === selectedNodeId ? 'border-accent/60 tone-well-60' : 'border-line/35 tone-well-40 hover:border-accent/40'
            )}
          >
            <Icon className={cn('mt-0.5 h-3 w-3 shrink-0', p.severity === 'error' ? 'text-alert' : 'text-warn')} />
            <span className="min-w-0 flex-1 text-ink">{p.message}</span>
            {(p.fixes ?? []).map((fix) => (
              <button
                key={fix.label}
                type="button"
                title={fix.label}
                onClick={(e) => {
                  e.stopPropagation()
                  onFix(fix)
                }}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-line/50 px-1.5 py-0.5 font-label text-[9.5px] font-semibold text-dim hover:border-accent hover:text-accent"
              >
                <Wrench className="h-2.5 w-2.5" />
                {fix.label}
              </button>
            ))}
          </div>
        )
      })}
    </div>
  )
}
