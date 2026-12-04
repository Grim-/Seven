import type { StoryNode } from '@shared/game/storyboards'
import { noteFailure } from '../../../store/problems'
import type { ExecutionContext, StoryNodeDef } from './types'

const defs = new Map<StoryNode['kind'], StoryNodeDef>()

export function registerStoryNode(def: StoryNodeDef): void {
  defs.set(def.kind, def)
}

export function registerSideEffectNode(
  kind: StoryNode['kind'],
  runEffect: (node: StoryNode, ctx: ExecutionContext) => void | Promise<void>
): void {
  registerStoryNode({
    kind,
    runEffect,
    async execute(node, ctx, step) {
      try {
        await runEffect(node, ctx)
      } catch (err) {
        noteFailure('storyboard', `Storyboard effect "${node.title}" failed`)(err)
      }
      step.advance('next')
    }
  })
}

export function getStoryNode(kind: StoryNode['kind']): StoryNodeDef | undefined {
  return defs.get(kind)
}
