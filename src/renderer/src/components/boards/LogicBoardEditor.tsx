import { useCallback, useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, Cpu, Plus, Trash2 } from 'lucide-react'
import type { PlacedGraphDoc, PlacedNodeDoc } from '@shared/graphTypes'
import type { Storyboard } from '@shared/game/storyboards'
import { logicNodeRegistry } from '@shared/game/logicBoards/nodes'
import {
  applyLogicGraphDoc,
  storyboardToLogicGraphDoc
} from '@shared/game/logicBoards/graphDoc'
import { useExtensions } from '../../lib/useExtensions'
import { useCommandHistory } from '../../lib/commandHistory'
import {
  GraphCanvasSlate,
  GraphProblemsPanel,
  GraphSlateStackProvider,
  NodeGraphEditor,
  useGraphDocEditor
} from '../nodeGraph'
import { Button } from '../ui'
import { StudioItemHeader } from '../studio/StudioItemHeader'
import { tagSuggestions } from '../studio/tagCounts'
import { StoryboardSwitcher } from '../worlds/storyboardEditor/StoryboardSwitcher'
import { LogicBoardTools } from './LogicBoardTools'

interface Props {
  board: Storyboard
  worldId: string
  allBoards: readonly Storyboard[]
  hideBoardBar?: boolean
  onBack?: () => void
  onSave: (next: Storyboard) => void
  onSelectBoard: (boardId: string) => void
  onCreateNew: () => void
  onDelete?: () => void
}

const PORT_LEGEND = [
  { label: 'Exec', dot: 'bg-alert' },
  { label: 'Primitives', dot: 'bg-tint-cyan' },
  { label: 'Entity', dot: 'bg-accent' },
  { label: 'World / Map', dot: 'bg-ok' }
] as const

/**
 * Dedicated typed-port Logic Board Studio built directly on Seven's shared
 * `useGraphDocEditor` + `NodeGraphEditor` + `GraphCanvasSlate` platform
 * (full visual & UX parity with Map Generator and VFX Studio).
 */
export function LogicBoardEditor({
  board,
  worldId,
  allBoards,
  hideBoardBar = false,
  onBack,
  onSave,
  onSelectBoard,
  onCreateNew,
  onDelete
}: Props) {
  const nodeDefs = useExtensions(logicNodeRegistry)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [problemsOpen, setProblemsOpen] = useState(false)
  const cmdHistory = useCommandHistory(board.id)

  const doc = useMemo<PlacedGraphDoc<PlacedNodeDoc>>(() => storyboardToLogicGraphDoc(board), [board])

  const setDoc = useCallback(
    (updater: PlacedGraphDoc<PlacedNodeDoc> | ((prev: PlacedGraphDoc<PlacedNodeDoc>) => PlacedGraphDoc<PlacedNodeDoc>)) => {
      const nextDoc = typeof updater === 'function' ? updater(doc) : updater
      onSave(applyLogicGraphDoc(board, { ...nextDoc, id: board.id, name: board.title }))
    },
    [board, doc, onSave]
  )

  const { editorProps, problems, applyFix } = useGraphDocEditor<PlacedNodeDoc, PlacedGraphDoc<PlacedNodeDoc>>({
    nodes: logicNodeRegistry,
    defs: nodeDefs,
    graph: doc,
    setGraph: setDoc,
    run: null,
    clipboardScope: 'logicBoard',
    selectedNodeId,
    onSelectNode: setSelectedNodeId
  })

  const errorCount = problems.filter((p) => p.severity === 'error').length
  const tagSuggestionList = useMemo(() => tagSuggestions(allBoards), [allBoards])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* Logic Board Top Bar (Blue-accented, zero Storyboard-only chrome) */}
      {!hideBoardBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tint-blue/40 tone-sidebar-80 px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <Button size="sm" variant="ghost" icon={<ArrowLeft className="h-3.5 w-3.5" />} onClick={onBack} title="Return to Boards Studio">
                Boards
              </Button>
            )}
            <StoryboardSwitcher
              activeBoard={board}
              boards={[...allBoards]}
              worldId={worldId}
              onSelect={onSelectBoard}
              onCreateNew={onCreateNew}
            />
            <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={onCreateNew}>
              New
            </Button>
            <span className="h-4 w-px bg-line/60" aria-hidden />
            <StudioItemHeader
              name={board.title}
              onRename={(title) => onSave({ ...board, title })}
              tags={board.tags ?? []}
              onTags={(tags) => onSave({ ...board, tags })}
              tagSuggestions={tagSuggestionList}
              description={board.description}
              onDescription={(description) => onSave({ ...board, description })}
            />
            <span className="h-4 w-px bg-line/60" aria-hidden />

            <LogicBoardTools
              board={board}
              worldId={worldId}
              allBoards={allBoards}
              onToggleDmCallable={(dmCallable) => onSave({ ...board, dmCallable: dmCallable || undefined })}
              onChangeSignals={(signals) =>
                onSave({
                  ...board,
                  trigger: {
                    ...board.trigger,
                    ...(signals.length ? { signals } : { signals: undefined })
                  }
                })
              }
              onSelectBoard={onSelectBoard}
            />

            {problems.length > 0 && (
              <Button
                size="sm"
                variant={problemsOpen ? 'primary' : 'ghost'}
                icon={<AlertTriangle className="h-3.5 w-3.5 text-warn" />}
                onClick={() => setProblemsOpen((v) => !v)}
              >
                {errorCount > 0 ? `${errorCount} Error${errorCount === 1 ? '' : 's'}` : `${problems.length} Issue${problems.length === 1 ? '' : 's'}`}
              </Button>
            )}

            {onDelete && (
              <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5 text-alert" />} onClick={onDelete}>
                Delete
              </Button>
            )}
          </div>

          {/* Semantic Port Color Legend */}
          <div className="flex items-center gap-3 text-[10px] text-dim">
            <span className="inline-flex items-center gap-1 font-label font-bold caps-8 text-tint-blue">
              <Cpu className="h-3 w-3" />
              Ports:
            </span>
            {PORT_LEGEND.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1">
                <span className={`inline-block h-2 w-2 rounded-full ${item.dot}`} />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Full-Viewport Shared NodeGraphEditor Canvas */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <GraphSlateStackProvider>
          <NodeGraphEditor<PlacedNodeDoc>
            {...editorProps}
            editorId="logic-board"
            history={cmdHistory.canvasHistory}
          />

          <GraphCanvasSlate
            open={problemsOpen}
            storageKey="logic-problems"
            title={`Graph Problems (${problems.length})`}
            onClose={() => setProblemsOpen(false)}
          >
            <GraphProblemsPanel
              problems={problems}
              selectedNodeId={selectedNodeId}
              onSelectNode={(id) => setSelectedNodeId(id)}
              onFix={applyFix}
            />
          </GraphCanvasSlate>
        </GraphSlateStackProvider>
      </div>
    </div>
  )
}
