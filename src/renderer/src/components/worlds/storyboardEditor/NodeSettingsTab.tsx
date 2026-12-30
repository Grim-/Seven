import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Copy,
  Pin,
  Plus,
  Trash2,
  Unlink
} from 'lucide-react'
import { boardNodeRegistry } from '@shared/extensions/nodes/registry'
import {
  exposableFieldsForNode,
  isMissingNode,
  isStageNode,
  MISSING_NODE_TEXT,
  STORY_NODE_BY_KIND,
  type Storyboard,
  type StoryEdge,
  type StoryNode,
  type StoryNodeCatalogEntry
} from '@shared/game/storyboards'
import { ExtensionSchemaInspector } from '../../canvasEditor/ExtensionSchemaInspector'
import { openArtMenu } from '../../play/stageVisuals'
import { Button, DraftInput, NamedIcon } from '../../ui'
import { StoryNodeInspectorFields } from '../StoryNodeInspectorFields'
import { getNodeCard } from '../inspector/cardRegistry'
import { isVisualDisplayNode, StoryNodeVisualPreview } from '../StoryNodeVisualPreview'
import { nodeIcon } from './icons'

export function NodeSettingsTab({
  worldId,
  activeBoard,
  selectedNode,
  selectedMeta,
  selectedNodeWires,
  exposeOpen,
  setExposeOpen,
  allBoardOptions,
  boardById,
  persistBoard,
  updateSelectedNode,
  duplicateNode,
  openSubGraph,
  createAndLinkSubGraph,
  openSceneDirector,
  setSelectedNodeId,
  setSelectedNodeIds
}: {
  worldId: string
  activeBoard: Storyboard
  selectedNode: StoryNode | null
  selectedMeta: StoryNodeCatalogEntry | null
  selectedNodeWires: readonly StoryEdge[]
  exposeOpen: boolean
  setExposeOpen: (next: boolean | ((prev: boolean) => boolean)) => void
  allBoardOptions: { value: string; label: string; group: string }[]
  boardById: Map<string, Storyboard>
  persistBoard: (next: Storyboard) => void
  updateSelectedNode: (patch: Partial<StoryNode>, dataPatch?: Partial<StoryNode['data']>) => void
  duplicateNode: (node: StoryNode) => void
  openSubGraph: (targetBoardId: string) => void
  createAndLinkSubGraph: (node: StoryNode) => Promise<void>
  openSceneDirector?: (nodeId: string) => void
  setSelectedNodeId: (id: string | null) => void
  setSelectedNodeIds: (next: string[]) => void
}) {
  return (

    selectedNode && isMissingNode(selectedNode.kind) ? (
      <div className="flex flex-col gap-2 py-6 text-center text-[11px] text-dim">
        <p className="font-semibold text-alert">{selectedNode.title}</p>
        <p className="font-data text-[10.5px] text-faint">{selectedNode.kind}</p>
        <p className="text-[10.5px] text-faint">{MISSING_NODE_TEXT}</p>
      </div>
    ) : !selectedNode || !selectedMeta ? (
      <div className="flex flex-col gap-2 py-6 text-center text-[11px] text-dim">
        <p className="font-semibold text-ink">No node selected</p>
        <p className="text-[10.5px] text-faint">
          Click a node to edit it, drag a box to multi-select, or right-click empty space to add a node.
        </p>
      </div>
    ) : (
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        {/* Single Compact Header Row: Icon + Compact Inline Title + Sub-Graph Action + Entry/Copy/Unlink/Delete (NO triple title repetition or full-width stretched input!) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/40 pb-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-accent" title={selectedMeta.label}>
              {nodeIcon(selectedNode.kind) ?? (
                <NamedIcon name={boardNodeRegistry.get(selectedNode.kind)?.icon ?? 'Box'} className="h-3.5 w-3.5" />
              )}
            </span>
            <DraftInput
              value={selectedNode.title}
              onValue={(next) => updateSelectedNode({ title: next })}
              placeholder={selectedMeta.label}
              className="h-7 w-56 max-w-[45vw] border border-line/50 tone-well-70 px-2 font-display text-[12px] font-bold text-ink focus:border-accent focus:outline-none"
            />
            {Boolean(getNodeCard(selectedNode.kind)?.Director) && openSceneDirector && (
              <Button
                size="sm"
                variant="primary"
                icon={<Clapperboard className="h-3.5 w-3.5" />}
                onClick={() => openSceneDirector(selectedNode.id)}
              >
                Scene Director ↗
              </Button>
            )}
            {Boolean(boardNodeRegistry.get(selectedNode.kind)?.subGraph) && (
              selectedNode.data.storyboardId && boardById.has(selectedNode.data.storyboardId) ? (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<ArrowUpRight className="h-3.5 w-3.5" />}
                  onClick={() => openSubGraph(selectedNode.data.storyboardId!)}
                >
                  Open
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => void createAndLinkSubGraph(selectedNode)}
                >
                  New
                </Button>
              )
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              title="Duplicate node"
              onClick={() => duplicateNode(selectedNode)}
              className="flex h-6 w-6 items-center justify-center text-dim hover:text-ink cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            {selectedNodeWires.length > 0 && (
              <button
                type="button"
                title={`Disconnect all wires (${selectedNodeWires.length})`}
                onClick={() => {
                  const wireIds = new Set(selectedNodeWires.map((w) => w.id))
                  persistBoard({ ...activeBoard, edges: activeBoard.edges.filter((e) => !wireIds.has(e.id)) })
                }}
                className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent cursor-pointer"
              >
                <Unlink className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              title="Delete node"
              onClick={() => {
                const nextNodes = activeBoard.nodes.filter((n) => n.id !== selectedNode.id)
                const nextEdges = activeBoard.edges.filter(
                  (e) => e.fromNodeId !== selectedNode.id && e.toNodeId !== selectedNode.id
                )
                persistBoard({
                  ...activeBoard,
                  nodes: nextNodes,
                  edges: nextEdges
                })
                setSelectedNodeId(null)
                setSelectedNodeIds([])
              }}
              className="flex h-6 w-6 items-center justify-center text-dim hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Live WYSIWYG Preview ONLY for non-stage visual display nodes (stage nodes render inside split-pane SceneStudioShell!) */}
        {isVisualDisplayNode(selectedNode.kind) && !isStageNode(selectedNode.kind) && (
          <div className="h-32 w-full overflow-hidden border border-line/55">
            <StoryNodeVisualPreview
              node={selectedNode}
              variant="inspector"
              onPickArt={(e) =>
                openArtMenu(e, {
                  title: `Backdrop — ${selectedNode.title}`,
                  prompt: selectedNode.data.text || selectedNode.data.caption || `${activeBoard.title} — ${selectedNode.title}`,
                  currentImage: selectedNode.data.image || null,
                  onPicked: (assetId) => updateSelectedNode({}, { image: assetId || undefined })
                })
              }
              onClearArt={() => updateSelectedNode({}, { image: undefined })}
            />
          </div>
        )}

        {/* Full Typed Live-Picker Node Controls (Stage nodes get full-height split studio; custom registered nodes auto-render via ExtensionSchemaInspector) */}
        <div className={isStageNode(selectedNode.kind) ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1'}>
          {!STORY_NODE_BY_KIND[selectedNode.kind] && boardNodeRegistry.get(selectedNode.kind)?.params?.length ? (
            <ExtensionSchemaInspector
              fields={boardNodeRegistry.get(selectedNode.kind)!.params!}
              values={selectedNode.data as Record<string, unknown>}
              onChange={(patch) => updateSelectedNode({}, patch as Partial<StoryNode['data']>)}
            />
          ) : (
            <StoryNodeInspectorFields
              worldId={worldId}
              board={activeBoard}
              node={selectedNode}
              boardTitle={activeBoard.title}
              allBoardOptions={allBoardOptions.filter((o) => o.value !== activeBoard.id)}
              targetSubBoard={
                boardNodeRegistry.get(selectedNode.kind)?.subGraph && selectedNode.data.storyboardId
                  ? (boardById.get(selectedNode.data.storyboardId) ?? null)
                  : null
              }
              onPatchData={(patch) => updateSelectedNode({}, patch)}
            />
          )}
        </div>

        {/* Compact Collapsible Sub-Graph Field Exposure Fold (collapsed by default unless pinned!) */}
        {!boardNodeRegistry.get(selectedNode.kind)?.subGraph && (() => {
          const fields = exposableFieldsForNode(selectedNode)
          if (!fields.length) return null
          const pinnedCount = (selectedNode.exposedFields ?? []).length
          const isOpen = exposeOpen || pinnedCount > 0
          return (
            <div className="shrink-0 border-t border-line/35 pt-2">
              <button
                type="button"
                onClick={() => setExposeOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-1 text-left font-label text-[9.5px] font-bold caps-8 text-tint-cyan hover:text-ink cursor-pointer"
              >
                <span className="flex items-center gap-1">
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                  <Pin className="h-2.5 w-2.5" />
                  <span>Expose to Sub-Graph</span>
                </span>
                {pinnedCount > 0 && <span className="font-data text-[9.5px]">{pinnedCount} pinned</span>}
              </button>
              {isOpen && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {fields.map((spec) => {
                    const exposed = (selectedNode.exposedFields ?? []).includes(spec.key)
                    return (
                      <button
                        key={spec.key}
                        type="button"
                        title={
                          exposed
                            ? `Unpin "${spec.label}" from parent Sub-Graph inspector`
                            : `Pin "${spec.label}" so parent Sub-Graph nodes can override it`
                        }
                        onClick={() => {
                          const cur = selectedNode.exposedFields ?? []
                          const next = exposed ? cur.filter((k) => k !== spec.key) : [...cur, spec.key]
                          updateSelectedNode({ exposedFields: next.length ? next : undefined })
                        }}
                        className={`flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                          exposed
                            ? 'border-tint-cyan bg-tint-cyan/20 text-ink'
                            : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
                        }`}
                      >
                        <Pin className="h-2.5 w-2.5" />
                        {spec.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })()}
      </div>
    )

  )
}
