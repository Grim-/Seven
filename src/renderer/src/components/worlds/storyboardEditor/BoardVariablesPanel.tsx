import { useMemo } from 'react'
import { Variable } from 'lucide-react'
import { collectStoryboardVariables, type Storyboard } from '@shared/game/storyboards'

/** Every variable on the board, which node/output sets it, and which nodes read it — click a node to open it. */
export function BoardVariablesPanel({
  board,
  onSelectNode
}: {
  board: Storyboard
  onSelectNode?: (nodeId: string) => void
}) {
  const vars = useMemo(() => collectStoryboardVariables(board), [board])

  const nodeChip = (nodeId: string, text: string, tone: 'ok' | 'dim', title: string) => (
    <button
      key={`${nodeId}-${text}`}
      type="button"
      title={title}
      disabled={!onSelectNode}
      onClick={() => onSelectNode?.(nodeId)}
      className={`max-w-full truncate border px-1.5 py-0.5 text-left font-ui text-[10px] cursor-pointer disabled:cursor-default ${
        tone === 'ok' ? 'border-ok/40 text-ok hover:bg-ok/10' : 'border-line/45 text-dim hover:text-ink'
      }`}
    >
      {text}
    </button>
  )

  return (
    <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2.5">
      <span className="flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
        <Variable className="h-3 w-3" /> Variables ({vars.length})
      </span>
      {vars.length === 0 ? (
        <p className="text-[11px] text-faint">No variables yet. Choices, selectors, Set Variables and agent turns write them; use them later as {'{{name}}'}.</p>
      ) : (
        <div className="flex flex-col">
          {vars.map((v) => (
            <div key={v.name} className="flex flex-col gap-1 border-b border-line/25 py-1.5">
              <div className="flex items-center gap-2">
                <code className="font-data text-[11px] text-tint-cyan">{`{{${v.name}}}`}</code>
                {v.input && <span className="font-label text-[8.5px] caps-8 text-accent">input</span>}
                {!v.setters.length && !v.input && <span className="font-label text-[8.5px] caps-8 text-faint">set outside this board</span>}
              </div>
              {v.setters.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-label text-[8.5px] caps-8 text-faint">Set by</span>
                  {v.setters.map((s) => nodeChip(s.nodeId, `${s.nodeTitle} · ${s.via}`, 'ok', `Open "${s.nodeTitle}"`))}
                </div>
              )}
              {v.readers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-label text-[8.5px] caps-8 text-faint">Read by</span>
                  {v.readers.map((r) => nodeChip(r.nodeId, r.nodeTitle, 'dim', `Open "${r.nodeTitle}"`))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
