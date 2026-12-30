import { useCallback, useMemo, useState } from 'react'
import { AlertTriangle, ListTree } from 'lucide-react'
import { graphEvalKey, graphRunView, type PlacedGraphDoc, type PlacedNodeDoc } from '@shared/graphTypes'
import { formatLogicRecipe } from '@shared/graphTypes/logicRecipeDsl'
import type { Storyboard } from '@shared/game/storyboards'
import { logicNodesAmong } from '@shared/extensions/logicBoards/nodes'
import { logicNodeRegistry } from '@shared/game/logicBoards/nodes'
import {
  applyLogicGraphDoc,
  storyboardToLogicGraphDoc
} from '@shared/game/logicBoards/graphDoc'
import { useExtensions } from '../../lib/useExtensions'
import { useCommandHistory } from '../../lib/commandHistory'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import {
  GRAPH_PROPERTY_DRAG,
  GraphCanvasSlate,
  GraphProblemsPanel,
  GraphPropertiesPanel,
  GraphRunPanel,
  GraphSlateStackProvider,
  NodeGraphEditor,
  propertyTypeChoices,
  SlateToggleButton,
  useGraphDocEditor
} from '../nodeGraph'
import { WorldScopeProvider } from '../game/worldScope'
import { Button } from '../ui'
import { StudioHeader } from '../studio/StudioHeader'
import { saveBoardCopy } from '../worlds/boardCopy'
import { tagSuggestions } from '../studio/tagCounts'
import { StoryboardSwitcher } from '../worlds/storyboardEditor/StoryboardSwitcher'
import { useWorldActors } from '../nodeGraph/portEditors/logic/worldActors'
import { LogicBoardTools, type BoardRun } from './LogicBoardTools'
import { boardToneStyle } from './BoardBadge'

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

/**
 * Dedicated typed-port Logic Board Studio built directly on Seven's shared
 * `useGraphDocEditor` + `NodeGraphEditor` + `GraphCanvasSlate` platform
 * (full visual & UX parity with Map Generator and VFX Studio).
 */
export function LogicBoardEditor(props: Props) {
  return (
    <WorldScopeProvider worldId={props.worldId.trim() || null}>
      <ScopedLogicBoardEditor {...props} />
    </WorldScopeProvider>
  )
}

function ScopedLogicBoardEditor({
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

  const nodes = useMemo(() => logicNodesAmong((id) => allBoards.find((b) => b.id === id) ?? null), [allBoards])
  const [propertiesOpen, setPropertiesOpen] = useState(false)
  const [revealedProperty, setRevealedProperty] = useState<string | null>(null)
  const revealProperty = useCallback((id: string) => {
    setRevealedProperty(id)
    setPropertiesOpen(true)
  }, [])

  const { editorProps, problems, applyFix, placeProperty } = useGraphDocEditor<PlacedNodeDoc, PlacedGraphDoc<PlacedNodeDoc>>({
    nodes,
    defs: nodeDefs,
    graph: doc,
    setGraph: setDoc,
    run: null,
    clipboardScope: 'logicBoard',
    selectedNodeId,
    onSelectNode: setSelectedNodeId,
    onPropertyMade: revealProperty
  })
  const propertyTypes = useMemo(() => propertyTypeChoices(nodeDefs), [nodeDefs])
  const propertyDrops = useMemo(() => [{ type: GRAPH_PROPERTY_DRAG, drop: (id: string, at: { x: number; y: number }) => void placeProperty(id, at) }], [placeProperty])
  const propertyCount = doc.properties?.length ?? 0

  const [lastRun, setLastRun] = useState<BoardRun | null>(null)
  const shown = lastRun?.board.id === board.id ? lastRun : null
  const actors = useWorldActors(shown !== null)
  const runView = useMemo(() => {
    if (!shown) return null
    const ran = storyboardToLogicGraphDoc(shown.board)
    const names = new Map(actors.map((a) => [a.id, a.name]))
    const titleOf = (id: string) => {
      const node = ran.nodes.find((n) => n.id === id)
      return String(node?.params.label || (node && nodes.get(node.kind)?.label) || node?.kind || id)
    }
    return graphRunView(shown.record, ran.edges, titleOf, (id) => names.get(id) ?? id)
  }, [shown, actors, nodes])
  const outdated = useMemo(() => shown !== null && graphEvalKey(storyboardToLogicGraphDoc(shown.board)) !== graphEvalKey(doc), [shown, doc])
  const [reveal, setReveal] = useState<{ nodeId: string } | null>(null)
  const goToNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId)
    setReveal({ nodeId })
  }, [])

  const errorCount = problems.filter((p) => p.severity === 'error').length
  const tagSuggestionList = useMemo(() => tagSuggestions(allBoards), [allBoards])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* Unified Studio Header (Blue-accented for Logic Boards) */}
      {!hideBoardBar && (
        <StudioHeader
          className={boardToneStyle('logic').topBar}
          onBack={onBack}
          backLabel="Logic Board Studio"
          lead={
            <StoryboardSwitcher
              activeBoard={board}
              boards={[...allBoards]}
              worldId={worldId}
              onSelect={onSelectBoard}
              onCreateNew={onCreateNew}
            />
          }
          name={board.title}
          onRename={(title) => onSave({ ...board, title })}
          tags={board.tags ?? []}
          onTags={(tags) => onSave({ ...board, tags })}
          tagSuggestions={tagSuggestionList}
          description={board.description}
          onDescription={(description) => onSave({ ...board, description })}
          onNew={onCreateNew}
          onSaveCopy={() => void saveBoardCopy(board).then((copy) => copy && onSelectBoard(copy.id))}
          portability={{
            onImport: () => openPortableImport({ targetKind: 'storyboard' }),
            importLabel: 'Import Logic Board…',
            onExport: () =>
              openPortableExport({
                items: [{ kind: 'storyboard', id: worldId ? `${worldId}/${board.id}` : board.id, title: board.title }]
              }),
            exportLabel: `Export "${board.title}"…`,
            onCopyRecipe: () =>
              void navigator.clipboard
                .writeText(formatLogicRecipe(board))
                .then(() => toast.success('Copied .logicrecipe', `"${board.title}" copied to clipboard`))
                .catch(failed('Could not copy .logicrecipe')),
            copyRecipeLabel: 'Copy .logicrecipe'
          }}
          onDelete={onDelete}
          editorControls={
            <>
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
                onRun={setLastRun}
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
            </>
          }
        />
      )}

      {/* Full-Viewport Shared NodeGraphEditor Canvas */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <GraphSlateStackProvider>
          <NodeGraphEditor<PlacedNodeDoc>
            {...editorProps}
            editorId="logic-board"
            history={cmdHistory.canvasHistory}
            drops={propertyDrops}
            run={runView}
            reveal={reveal}
            toolbarExtra={
              <SlateToggleButton
                icon={<ListTree />}
                label={propertyCount ? `Properties ${propertyCount}` : 'Properties'}
                on={propertiesOpen}
                onClick={() => setPropertiesOpen((v) => !v)}
              />
            }
          />

          <GraphCanvasSlate
            open={propertiesOpen}
            storageKey="logic-properties"
            title="Properties"
            tag={`${propertyCount}`}
            defaultCorner="top-left"
            defaultWidth={380}
            defaultHeight={520}
            onClose={() => setPropertiesOpen(false)}
          >
            <GraphPropertiesPanel
              graph={doc}
              reveal={revealedProperty}
              types={propertyTypes}
              onChange={(properties) => setDoc((prev) => ({ ...prev, properties }))}
            />
          </GraphCanvasSlate>

          <GraphCanvasSlate
            open={shown !== null}
            storageKey="logic-run"
            title={shown?.title ?? 'Run'}
            tag={`${shown?.record.visitedNodes.length ?? 0} steps`}
            defaultCorner="bottom-left"
            defaultWidth={360}
            defaultHeight={320}
            onClose={() => setLastRun(null)}
          >
            <GraphRunPanel
              lines={runView?.lines ?? []}
              selectedNodeId={selectedNodeId}
              outdated={outdated}
              empty={shown?.record.visitedNodes.length ? 'It ran, and no step had anything to say.' : 'It has no On Trigger to start from.'}
              onPickNode={goToNode}
            />
          </GraphCanvasSlate>

          <GraphCanvasSlate
            open={problemsOpen}
            storageKey="logic-problems"
            title={`Graph Problems (${problems.length})`}
            padded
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
