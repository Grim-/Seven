import { interpolateStoryVars } from '@shared/game/storyboards'
import { showName } from '@shared/ids'
import { CharacterCreationWalkthrough } from '../../../characterCreator/CharacterCreationWalkthrough'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'
import { applyCharacterSelectionBinding } from './characterSetup'

function CharacterCreatorStage({
  node,
  engine: vm,
  world,
  isStandalone,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const heading =
    interpolateStoryVars(node.data.pickerHeading ?? '', mergedFlags).trim() ||
    interpolateStoryVars(node.title, mergedFlags) ||
    'Forge Character Sheet'
  const confirmLabel =
    interpolateStoryVars(node.data.pickerActionLabel ?? '', mergedFlags).trim() || 'Create Character →'

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      darken="deep"
      className="relative flex h-full w-full flex-col overflow-hidden bg-bg px-6 py-5"
    >
      <CharacterCreationWalkthrough
        heading={heading}
        confirmLabel={confirmLabel}
        enabledSteps={node.data.creatorSteps}
        onCancel={vm.handleExit}
        onComplete={async (created) => {
          await applyCharacterSelectionBinding({
            sheetId: created.id,
            displayName: showName(created.title),
            node,
            vm,
            world,
            isStandalone
          })
          vm.advanceFromStage(node, 'next')
        }}
      />
    </StageShell>
  )
}

registerStoryNode({ kind: 'character_creator', Stage: CharacterCreatorStage })
