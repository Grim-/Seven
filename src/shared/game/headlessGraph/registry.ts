import type { StoryNodeKind } from '../storyboards'
import type { HeadlessLeafHandler, HeadlessStepHandler } from './types'

const LEAF_HANDLERS = new Map<StoryNodeKind, HeadlessLeafHandler>()
const STEP_HANDLERS = new Map<StoryNodeKind, HeadlessStepHandler>()

export function registerHeadlessLeaf(kind: StoryNodeKind, handler: HeadlessLeafHandler): void {
  LEAF_HANDLERS.set(kind, handler)
}

export function registerHeadlessStep(kind: StoryNodeKind, handler: HeadlessStepHandler): void {
  STEP_HANDLERS.set(kind, handler)
}

export function getHeadlessLeaf(kind: StoryNodeKind): HeadlessLeafHandler | undefined {
  return LEAF_HANDLERS.get(kind)
}

export function getHeadlessStep(kind: StoryNodeKind): HeadlessStepHandler | undefined {
  return STEP_HANDLERS.get(kind)
}
