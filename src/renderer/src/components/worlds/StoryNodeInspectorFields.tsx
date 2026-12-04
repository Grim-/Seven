import { isStageNode, type Storyboard, type StoryNode, type StoryNodeData } from '@shared/game/storyboards'
import { getNodeInspector } from './inspector/registry'
import { StagePresentationFields } from './inspector/StagePresentationFields'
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
  const staged = isStageNode(node.kind)
  if (!Editor && !staged) return null

  return (
    <div className="flex flex-col gap-2.5">
      {Editor && (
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
      )}
      {staged && <StagePresentationFields node={node} boardTitle={boardTitle} onPatchData={onPatchData} />}
    </div>
  )
}