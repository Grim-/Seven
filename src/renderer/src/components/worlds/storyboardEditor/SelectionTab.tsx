import {
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyStart,
  Layers,
  Trash2
} from 'lucide-react'
import { STORY_NODE_BY_KIND, type Storyboard, type StoryNode } from '@shared/game/storyboards'
import { Button } from '../../ui'
import { NODE_ICONS } from './icons'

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
  return (

    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between border-b border-line/40 pb-2">
        <span className="font-label text-[10px] font-bold caps-8 text-accent">
          {selectedMultiNodes.length} Nodes Selected
        </span>
        <span className="text-[10px] text-faint">Drag any to move all</span>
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
              <span className="text-accent">{NODE_ICONS[n.kind]}</span>
              <span className="truncate text-[11.5px] font-semibold text-ink">{n.title}</span>
            </span>
            <span className="shrink-0 font-data text-[9.5px] text-faint">{STORY_NODE_BY_KIND[n.kind].badge}</span>
          </button>
        ))}
      </div>
    </div>

  )
}
