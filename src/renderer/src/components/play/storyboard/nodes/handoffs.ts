import { interpolateStoryVars, resolveDynamicActorSheet } from '@shared/game/storyboards'
import { failed } from '../../../../lib/notify'
import { openMetaScene } from '../../../worldEvents/useMetaScene'
import { useDialogue } from '../../dialogue/dialogueStore'
import { usePlayMode } from '../../state/playModeStore'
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
    const speaker = resolveDynamicActorSheet(node.data.speakerRef, {
      playerSheet: ctx.host.playerSheet,
      party: ctx.host.save?.party,
      flags: ctx.getMergedFlags(),
      seed: node.id
    })
    ctx.completeForHandoff()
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
    ctx.completeForHandoff()
    if (eventId) {
      void openMetaScene(ctx.host.world, eventId).catch(failed('Could not open Meta-Event'))
    }
    step.halt()
  }
})

registerStoryNode({
  kind: 'open_shop',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const intro = node.data.text ? interpolateStoryVars(node.data.text, vars).trim() : undefined
    if (ctx.isStandalone) {
      ctx.recordBeat(`**${node.title || 'Shop'}:** ${intro || 'Opened merchant shop.'}`)
      step.advance('next')
      return
    }
    ctx.completeForHandoff()
    usePlayMode.getState().enterShop({
      shopKey: `${ctx.board.id}:${node.id}`,
      merchantSheet: null,
      title: interpolateStoryVars(node.title || 'Shop', vars),
      tableId: node.data.shopTableId?.trim() || '',
      staticStock: node.data.shopStock?.length ? node.data.shopStock : undefined,
      buyRate: node.data.buyRate ?? 1,
      sellRate: node.data.sellRate ?? 0.5,
      intro,
      returnTo: 'explore'
    })
    step.halt()
  }
})

registerStoryNode({
  kind: 'open_stage',
  execute(node, ctx, step) {
    const targetId = node.data.storyboardId?.trim()
    if (!targetId || ctx.isStandalone) {
      step.advance('next')
      return
    }
    ctx.completeForHandoff()
    usePlayMode.getState().enterStoryboard(targetId)
    step.halt()
  }
})
