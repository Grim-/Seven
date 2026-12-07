import { useEffect, useState } from 'react'
import { isStageNode, type Storyboard, type StoryNode, type StoryNodeData } from '@shared/game/storyboards'
import { getNodeInspector } from './inspector/registry'
import { SceneStudioShell } from './inspector/SceneStudioShell'
import { StoryVarProvider } from './storyboardEditor/storyVarContext'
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
  const [focusIndex, setFocusIndex] = useState(0)
  const [impactReplayTick, setImpactReplayTick] = useState(0)

  useEffect(() => {
    setFocusIndex(0)
  }, [node.id])

  if (!Editor && !staged) return null

  const triggerImpactReplay = () => setImpactReplayTick((t) => t + 1)

  const editorContent = Editor ? (
    <Editor
      worldId={worldId}
      board={board}
      node={node}
      boardTitle={boardTitle}
      allBoardOptions={allBoardOptions}
      targetSubBoard={targetSubBoard}
      opts={opts}
      onPatchData={onPatchData}
      focusIndex={focusIndex}
      onFocusIndex={setFocusIndex}
      onPreviewImpact={triggerImpactReplay}
    />
  ) : null

  if (staged) {
    return (
      <StoryVarProvider board={board} flagOptions={opts.flags}>
        <SceneStudioShell
          node={node}
          boardTitle={boardTitle}
          focusIndex={focusIndex}
          impactReplayTick={impactReplayTick}
          onTriggerImpactReplay={triggerImpactReplay}
          onPatchData={onPatchData}
          contentSlot={editorContent}
        />
      </StoryVarProvider>
    )
  }

  return (
    <StoryVarProvider board={board} flagOptions={opts.flags}>
      <div className="flex flex-col gap-2.5">{editorContent}</div>
    </StoryVarProvider>
  )
}
