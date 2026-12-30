import {
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyStart,
  ClipboardPaste,
  Layers,
  Trash2
} from 'lucide-react'
import { resolveStoryNodeMeta, type Storyboard, type StoryNode } from '@shared/game/storyboards'
import { toast } from '../../../store/toasts'
import { Button } from '../../ui'
import { nodeIcon } from './icons'
import { NODE_SECTION_LABELS, useStageClipboard, type NodeSectionKey } from './stageClipboard'

export function SelectionTab({
  activeBoard,
  selectedMultiNodes,
  selectedNodeIds,
  persistBoard,
  setSelectedNodeId,
  setSelectedNodeIds,
  alignSelectedNodes,
  collapseSelectionIntoSubGraph
}: {
  activeBoard: Storyboard
  selectedMultiNodes: readonly StoryNode[]
  selectedNodeIds: readonly string[]
  persistBoard: (next: Storyboard) => void
  setSelectedNodeId: (id: string | null) => void
  setSelectedNodeIds: (next: string[]) => void
  alignSelectedNodes: (axis: 'left' | 'top') => void
  collapseSelectionIntoSubGraph: (ids: readonly string[]) => Promise<void>
}) {
  const sections = useStageClipboard((s) => s.sections)
  const copiedSections = (Object.keys(sections) as NodeSectionKey[]).filter((k) => Boolean(sections[k]))

  const pasteSectionToSelection = (sec: NodeSectionKey) => {
    const entry = sections[sec]
    if (!entry) return
    const idSet = new Set(selectedNodeIds)
    persistBoard({
      ...activeBoard,
      nodes: activeBoard.nodes.map((n) =>
        idSet.has(n.id) ? { ...n, data: { ...n.data, ...structuredClone(entry.patch) } } : n
      )
    })
    toast.success(
      `Pasted ${NODE_SECTION_LABELS[sec]}`,
      `Applied from "${entry.fromTitle}" to ${selectedMultiNodes.length} nodes`
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between border-b border-line/40 pb-2">
        <span className="font-label text-[10px] font-bold caps-8 text-accent">
          {selectedMultiNodes.length} Nodes Selected
        </span>
        <span className="text-[10px] text-faint">Ctrl+C / Ctrl+V to copy group</span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          icon={<Layers className="h-3.5 w-3.5 text-tint-cyan" />}
          onClick={() => void collapseSelectionIntoSubGraph(selectedNodeIds)}
          className="justify-center"
        >
          Sub-Graph
        </Button>
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 className="h-3.5 w-3.5" />}
          onClick={() => {
            const gone = new Set(selectedNodeIds)
            const nextNodes = activeBoard.nodes.filter((n) => !gone.has(n.id))
            const nextEdges = activeBoard.edges.filter((e) => !gone.has(e.fromNodeId) && !gone.has(e.toNodeId))
            persistBoard({
              ...activeBoard,
              nodes: nextNodes,
              edges: nextEdges,
              entryNodeId: gone.has(activeBoard.entryNodeId) ? (nextNodes[0]?.id ?? '') : activeBoard.entryNodeId
            })
            setSelectedNodeId(null)
            setSelectedNodeIds([])
          }}
          className="justify-center"
        >
          Delete ({selectedMultiNodes.length})
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<AlignHorizontalJustifyStart className="h-3.5 w-3.5" />}
          onClick={() => alignSelectedNodes('left')}
          className="justify-center"
        >
          Align Left
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<AlignVerticalJustifyStart className="h-3.5 w-3.5" />}
          onClick={() => alignSelectedNodes('top')}
          className="justify-center"
        >
          Align Top
        </Button>
      </div>

      {/* Batch Paste Any Copied Generic Section onto All Selected Nodes */}
      {copiedSections.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
          <span className="font-label text-[9.5px] font-bold caps-8 text-tint-cyan">
            Paste Copied Section to All ({selectedMultiNodes.length})
          </span>
          <div className="flex flex-wrap gap-1">
            {copiedSections.map((sec) => {
              const entry = sections[sec]!
              return (
                <button
                  key={sec}
                  type="button"
                  title={`Apply ${NODE_SECTION_LABELS[sec]} copied from "${entry.fromTitle}" to all selected nodes`}
                  onClick={() => pasteSectionToSelection(sec)}
                  className="inline-flex items-center gap-1 border border-accent/50 bg-accent/12 px-2 py-1 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                >
                  <ClipboardPaste className="h-3 w-3" />
                  <span>{NODE_SECTION_LABELS[sec]}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col divide-y divide-line/25 border border-line/40 tone-well-40">
        {selectedMultiNodes.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => {
              setSelectedNodeId(n.id)
              setSelectedNodeIds([n.id])
            }}
            className="flex items-center justify-between gap-2 px-2 py-1.5 text-left hover:tone-card-40 cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="text-accent">{nodeIcon(n.kind)}</span>
              <span className="truncate text-[11.5px] font-semibold text-ink">{n.title}</span>
            </span>
            <span className="shrink-0 font-data text-[9.5px] text-faint">{resolveStoryNodeMeta(n.kind)?.badge ?? 'MISSING'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
