import {
  interpolateStoryVars,
  type StoryNode,
  type StoryScrollChoice
} from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { useDialogue } from '../../../dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from '../../../hud/AgentNarrationStream'
import { stageLayout } from '../../layouts'
import '../../layouts/all'
import type { StoryScrollViewProps } from '../../layouts/useStoryScroll'
import { registerStoryNode } from '../../registry'
import { applyStandaloneFlagMutations, type StageProps } from '../../types'

function StoryScrollStage({ node, engine: vm, world, isStandalone, playerSheet, playerGame, catalog, dayPhase, mergedFlags }: StageProps) {
  const t = (text?: string) => interpolateStoryVars(text ?? '', mergedFlags)
  const interpolatedNode: StoryNode = {
    ...node,
    title: t(node.title),
    data: {
      ...node.data,
      subtitle: node.data.subtitle ? t(node.data.subtitle) : undefined,
      text: node.data.text ? t(node.data.text) : undefined,
      choices: node.data.choices?.map((c) => ({
        ...c,
        label: t(c.label),
        outcomeText: c.outcomeText ? t(c.outcomeText) : undefined
      }))
    }
  }

  const Layout = stageLayout<StoryScrollViewProps>('story_scroll', node.data.layout)
  if (!Layout) return null

  return (
    <Layout
      world={world}
      node={interpolatedNode}
      flags={mergedFlags}
      playerSheet={playerSheet}
      playerGame={playerGame}
      catalog={catalog}
      dayPhase={dayPhase}
      onPickPort={async (portId, choice?: StoryScrollChoice, roll?) => {
        const passed = roll ? roll.passed : true
        if (choice) {
          const rollText = roll
            ? ` (${roll.label} check: rolled ${roll.total} vs DC ${roll.dc} — ${roll.passed ? 'Passed' : 'Failed'})`
            : ''
          const outcomeText = choice.outcomeText && passed ? ` → ${choice.outcomeText}` : ''
          vm.recordBeat(`**${interpolatedNode.title}** — Chose "${choice.label}"${rollText}${outcomeText}`)
        }
        if (passed && choice?.mutations?.length) {
          if (isStandalone) {
            applyStandaloneFlagMutations(choice.mutations, vm.setFlagValue)
          } else {
            await engine('worlds.applyMutations', { world, mutations: choice.mutations, actorSheet: playerSheet }).catch(
              failed('Could not apply choice outcome')
            )
          }
        }
        vm.advanceFromStage(node, portId, passed ? 'pass' : 'fail')
      }}
      onImprovise={(playerText) => {
        const varName = node.data.varName?.trim() || 'own_words'
        vm.setFlagValue(varName, playerText)
        vm.recordBeat(`**${interpolatedNode.title}** — In their own words: "${playerText}"`)
        vm.completeAndExit()
        if (!isStandalone) useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
      }}
      onUpdateImage={(assetId) => vm.patchNodeImage(node.id, assetId)}
      onClose={vm.handleExit}
    />
  )
}
registerStoryNode({ kind: 'story_scroll', Stage: StoryScrollStage })
