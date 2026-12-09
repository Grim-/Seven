import { interpolateStoryVars } from '@shared/game/storyboards'
import { registerRunNode } from '../registry'
import { subGraphDepth } from './composites'

registerRunNode('chat_handoff', {
  step(node, rt) {
    if (subGraphDepth(rt) > 0) {
      if (node.data.openingPrompt?.trim()) rt.recordBeat(interpolateStoryVars(node.data.openingPrompt, rt.flags()))
      return { unwind: 'pass' }
    }
    return { end: node }
  }
})

/** Hands the Play view a dialogue, meta scene, shop or stage; the run waits until a Play screen picks it up. */
registerRunNode('dialogue', {
  step(node, rt) {
    if (!rt.isStandalone) return { wait: true }
    if (node.data.openingLine) rt.recordBeat(`${node.title}: "${interpolateStoryVars(node.data.openingLine, rt.flags())}"`)
    return { port: 'next' }
  }
})

registerRunNode('meta_event', {
  step: (_node, rt) => (rt.isStandalone ? { port: 'next' } : { wait: true })
})

registerRunNode('open_shop', {
  step(node, rt) {
    if (!rt.isStandalone) return { wait: true }
    const intro = node.data.text ? interpolateStoryVars(node.data.text, rt.flags()).trim() : ''
    rt.recordBeat(`**${node.title || 'Shop'}:** ${intro || 'Opened merchant shop.'}`)
    return { port: 'next' }
  }
})

registerRunNode('open_stage', {
  step: (node, rt) => (!node.data.storyboardId?.trim() || rt.isStandalone ? { port: 'next' } : { wait: true })
})
