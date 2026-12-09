import { useEffect, useRef } from 'react'
import { interpolateStoryVars, resolveDynamicActorSheet } from '@shared/game/storyboards'
import { failed } from '../../../../lib/notify'
import { openMetaScene } from '../../../worldEvents/useMetaScene'
import { useDialogue } from '../../dialogue/dialogueStore'
import { usePlayMode } from '../../state/playModeStore'
import { registerStoryNode } from '../registry'
import type { StoryboardEngine } from '../StoryboardEngine'
import type { StageProps } from '../types'

/**
 * The run pauses on these nodes in a world and a Play screen takes it from there: the screen opens
 * what the node asked for and lets the run go, which is what these nodes did inline before.
 */
function useHandoff(vm: StoryboardEngine, nodeId: string, open: () => void): void {
  const act = useRef(open)
  act.current = open
  useEffect(() => {
    vm.completeForHandoff()
    act.current()
  }, [vm, nodeId])
}

function DialogueStage({ node, engine: vm, save, playerSheet, mergedFlags }: StageProps): null {
  useHandoff(vm, node.id, () => {
    const speaker = resolveDynamicActorSheet(node.data.speakerRef, {
      playerSheet,
      party: save?.party,
      flags: mergedFlags,
      seed: node.id
    })
    useDialogue.getState().openConversation(speaker, node.title || speaker)
  })
  return null
}

function MetaEventStage({ node, engine: vm, world }: StageProps): null {
  useHandoff(vm, node.id, () => {
    const eventId = node.data.eventId?.trim()
    if (eventId) void openMetaScene(world, eventId).catch(failed('Could not open Meta-Event'))
  })
  return null
}

function OpenShopStage({ node, engine: vm, mergedFlags }: StageProps): null {
  useHandoff(vm, node.id, () => {
    const intro = node.data.text ? interpolateStoryVars(node.data.text, mergedFlags).trim() : undefined
    usePlayMode.getState().enterShop({
      shopKey: `${vm.getSnapshot().board?.id ?? ''}:${node.id}`,
      merchantSheet: null,
      title: interpolateStoryVars(node.title || 'Shop', mergedFlags),
      tableId: node.data.shopTableId?.trim() || '',
      staticStock: node.data.shopStock?.length ? node.data.shopStock : undefined,
      buyRate: node.data.buyRate ?? 1,
      sellRate: node.data.sellRate ?? 0.5,
      intro,
      returnTo: 'explore'
    })
  })
  return null
}

function OpenStageStage({ node, engine: vm }: StageProps): null {
  useHandoff(vm, node.id, () => {
    const targetId = node.data.storyboardId?.trim()
    if (targetId) usePlayMode.getState().enterStoryboard(targetId)
  })
  return null
}

registerStoryNode({ kind: 'dialogue', Stage: DialogueStage })
registerStoryNode({ kind: 'meta_event', Stage: MetaEventStage })
registerStoryNode({ kind: 'open_shop', Stage: OpenShopStage })
registerStoryNode({ kind: 'open_stage', Stage: OpenStageStage })
