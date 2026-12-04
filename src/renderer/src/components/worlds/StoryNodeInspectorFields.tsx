import type { Storyboard, StoryNode, StoryNodeData } from '@shared/game/storyboards'
import { getNodeInspector } from './inspector/registry'
import { useStoryboardLiveOptions } from './StoryNodeMutationEditor'

// Auto-discover every self-registering inspector module
import.meta.glob('./inspector/editors/**/*.tsx', { eager: true })

export function StoryNodeInspectorFields({
  worldId,
  board,
  node,
  boardTitle,
  allBoardOptions,
  targetSubBoard = null,
  onPatchData
}: {
  worldId: string
  board: Storyboard
  node: StoryNode
  boardTitle: string
  allBoardOptions: { value: string; label: string; group: string }[]
  targetSubBoard?: Storyboard | null
  onPatchData: (patch: Partial<StoryNodeData>) => void
}) {
  const opts = useStoryboardLiveOptions(worldId, board)
  const Editor = getNodeInspector(node.kind)
  if (!Editor) return null

  return (
    <Editor
      worldId={worldId}
      board={board}
      node={node}
      boardTitle={boardTitle}
      allBoardOptions={allBoardOptions}
      targetSubBoard={targetSubBoard}
      opts={opts}
      onPatchData={onPatchData}
    />
  )
}