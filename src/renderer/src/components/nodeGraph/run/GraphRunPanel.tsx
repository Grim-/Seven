import { useRef } from 'react'
import { History } from 'lucide-react'
import type { GraphRunLine } from '@shared/graphTypes'
import { cn } from '../../../lib/cn'
import { VirtualList } from '../../ui'
import { RUN_LOOK } from './GraphRunMarks'

/** What a run did, line by line, problems first; clicking a line goes to the node it came from. */
export function GraphRunPanel({
  lines,
  selectedNodeId,
  outdated = false,
  empty,
  onPickNode
}: {
  lines: readonly GraphRunLine[]
  selectedNodeId: string | null
  /** The graph has changed since, so running it again may go another way. */
  outdated?: boolean
  /** Shown when the run had nothing to say. */
  empty: string
  onPickNode: (nodeId: string) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-1.5 p-2">
      {outdated && (
        <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-warn">
          <History className="h-3.5 w-3.5 shrink-0" />
          Changed since this run
        </div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        {lines.length === 0 ? (
          <div className="p-3 text-center text-[11px] text-dim">{empty}</div>
        ) : (
          <VirtualList count={lines.length} scroller={scroller} estimate={40} gap={4} overscan={10} keyOf={(i) => i}>
            {(i) => {
              const line = lines[i]
              const { icon: Icon, text } = RUN_LOOK[line.status]
              return (
                <button
                  type="button"
                  title="Go to this node"
                  onClick={() => onPickNode(line.nodeId)}
                  className={cn(
                    'flex w-full cursor-pointer items-start gap-1.5 border px-1.5 py-1 text-left leading-snug touch:py-2',
                    line.nodeId === selectedNodeId ? 'border-accent/60 tone-well-60' : 'border-line/35 tone-well-40 hover:border-accent/40'
                  )}
                >
                  <Icon className={cn('mt-0.5 h-3 w-3 shrink-0', text)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-label text-[9.5px] font-semibold text-dim">{line.title}</span>
                    <span className={cn('block break-words text-[11px]', line.status === 'fail' ? 'text-alert' : 'text-ink')}>{line.text}</span>
                  </span>
                </button>
              )
            }}
          </VirtualList>
        )}
      </div>
    </div>
  )
}
