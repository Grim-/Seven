import {
  interpolateStoryVars,
  type StoryNode,
  type StoryScrollChoice
} from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { useDialogue } from '../../../dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from '../../../hud/AgentNarrationStream'
import { sendParleyToChat } from '../../../parleyBridge'
import { stageLayout } from '../../layouts'
import '../../layouts/all'
import type { StoryScrollViewProps } from '../../layouts/useStoryScroll'
import { registerStoryNode } from '../../registry'
import { StagePropsLayer, useStagePropHandler } from '../../StagePropsLayer'
import { applyStandaloneFlagMutations, type StageProps } from '../../types'

function StoryScrollStage(stageProps: StageProps) {
  const { node, engine: vm, world, isStandalone, save, playerSheet, playerGame, catalog, dayPhase, mergedFlags, activeMoodScope, activeWeather } = stageProps
  const onInteractProp = useStagePropHandler(stageProps)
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
        outcomeText: c.outcomeText ? t(c.outcomeText) : undefined,
        failOutcomeText: c.failOutcomeText ? t(c.failOutcomeText) : undefined
      }))
    }
  }

  const Layout = stageLayout<StoryScrollViewProps>('story_scroll', node.data.layout)
  if (!Layout) return null

  return (
    <div className="relative h-full w-full">
      <Layout
        world={world}
        node={interpolatedNode}
        flags={mergedFlags}
        playerSheet={playerSheet}
        playerGame={playerGame}
        catalog={catalog}
        dayPhase={dayPhase}
        activeMoodScope={activeMoodScope}
        activeWeather={activeWeather}
        onPickPort={async (portId, choice?: StoryScrollChoice, roll?) => {
          const passed = roll ? roll.passed : true
          if (choice) {
            const rollText = roll
              ? roll.isChance
                ? ` (${roll.label}: rolled ${roll.roll}% — ${roll.passed ? 'Passed' : 'Failed'})`
                : ` (${roll.label} check: rolled ${roll.total} vs DC ${roll.dc} — ${roll.passed ? 'Passed' : 'Failed'})`
              : ''
            const pickedOutcome = passed ? choice.outcomeText : choice.failOutcomeText
            const outcomeText = pickedOutcome ? ` → ${pickedOutcome}` : ''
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
          const edges = vm.getSnapshot().board?.edges ?? []
          if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === 'improv')) {
            vm.advanceFromStage(node, 'improv')
            return
          }
          if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === 'next')) {
            vm.advanceFromStage(node, 'next')
            return
          }
          if (!isStandalone) {
            vm.completeForHandoff()
            useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
            sendParleyToChat({
              npcSheet: null,
              npcName: interpolatedNode.title || 'Stage Direction',
              worldId: world,
              saveId: save?.id ?? null,
              playerSheet,
              said: playerText,
              effectLines: interpolatedNode.data.text?.trim() ? [`Scene: ${interpolatedNode.data.text.trim()}`] : undefined,
              flags: mergedFlags
            })
            return
          }
          vm.completeAndExit()
        }}
        onUpdateImage={(assetId) => vm.patchNodeImage(node.id, assetId)}
        onClose={vm.handleExit}
      />
      {node.data.props && node.data.props.length > 0 && (
        <>
          <StagePropsLayer props={node.data.props} zBand="behind_cast" triggerKey={node.id} flags={mergedFlags} onInteract={onInteractProp} className="z-[8]" />
          <StagePropsLayer props={node.data.props} zBand="over_cast" triggerKey={node.id} flags={mergedFlags} onInteract={onInteractProp} className="z-[12]" />
          <StagePropsLayer props={node.data.props} zBand="over_ui" triggerKey={node.id} flags={mergedFlags} onInteract={onInteractProp} className="z-[14]" />
        </>
      )}
    </div>
  )
}
registerStoryNode({ kind: 'story_scroll', Stage: StoryScrollStage })
