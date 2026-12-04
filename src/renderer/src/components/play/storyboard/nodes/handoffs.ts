import { interpolateStoryVars } from '@shared/game/storyboards'
import { failed } from '../../../../lib/notify'
import { openMetaScene } from '../../../worldEvents/useMetaScene'
import { useDialogue } from '../../dialogue/dialogueStore'
import { registerStoryNode } from '../registry'

registerStoryNode({
  kind: 'chat_handoff',
  execute(node, ctx, step) {
    const insideSubGraph = ctx.stack.some((f) => f.isSubGraph)
    if (insideSubGraph) {
      if (node.data.openingPrompt?.trim()) {
        ctx.recordBeat(interpolateStoryVars(node.data.openingPrompt, ctx.getMergedFlags()))
      }
      step.unwind('pass')
      return
    }
    ctx.fireChatHandoff(node)
    step.halt()
  }
})

registerStoryNode({
  kind: 'dialogue',
  execute(node, ctx, step) {
    if (ctx.isStandalone) {
      if (node.data.openingLine) {
        ctx.recordBeat(`${node.title}: "${interpolateStoryVars(node.data.openingLine, ctx.getMergedFlags())}"`)
      }
      step.advance('next')
      return
    }
    const speaker = node.data.speakerRef?.trim() || null
    ctx.completeAndExit()
    useDialogue.getState().openConversation(speaker, node.title || speaker)
    step.halt()
  }
})

registerStoryNode({
  kind: 'meta_event',
  execute(node, ctx, step) {
    if (ctx.isStandalone) {
      step.advance('next')
      return
    }
    const eventId = node.data.eventId?.trim()
    ctx.completeAndExit()
    if (eventId) {
      void openMetaScene(ctx.host.world, eventId).catch(failed('Could not open Meta-Event'))
    }
    step.halt()
  }
})
