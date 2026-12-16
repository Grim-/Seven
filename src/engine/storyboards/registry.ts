import type { StoryNode, StoryNodeKind } from '@shared/game/storyboards'
import type { RunBranchStatus, RunFrame } from '@shared/game/storyboards/run'
import type { RunContext } from './context'

export type BranchStatus = RunBranchStatus

/** Where a node sends the run next. */
export type StepResult =
  | { port: string; status?: BranchStatus }
  | { goto: string }
  | { unwind: BranchStatus }
  | { wait: true }
  | { end: StoryNode | null }

export interface RunNodeDef {
  /** Does its work, then the run continues out of `next`. `parallel` runs only this part of its branches. */
  effect?: (node: StoryNode, rt: RunContext) => void
  /** Decides where the run goes next. */
  step?: (node: StoryNode, rt: RunContext) => StepResult
}

/** What a frame does when the branch under it finishes: jump somewhere, or pass a status further up. */
export type FrameUnwind = { goto: string } | { status: BranchStatus }
export type FrameUnwinder = (frame: RunFrame, status: BranchStatus, rt: RunContext) => FrameUnwind

const nodes = new Map<string, { def: RunNodeDef; ownerId?: string }>()
const frames = new Map<string, FrameUnwinder>()

export function registerRunNode(kind: StoryNodeKind | string, def: RunNodeDef, ownerId?: string): () => void {
  nodes.set(kind, { def, ownerId })
  return () => {
    const cur = nodes.get(kind)
    if (cur && cur.def === def) nodes.delete(kind)
  }
}

export function unregisterRunNodesByOwner(ownerId: string): void {
  for (const [kind, entry] of nodes.entries()) {
    if (entry.ownerId === ownerId) nodes.delete(kind)
  }
}

export function getRunNode(kind: StoryNodeKind | string): RunNodeDef | undefined {
  return nodes.get(kind)?.def
}

export function registerRunFrame(kind: string, unwind: FrameUnwinder): void {
  frames.set(kind, unwind)
}

export function getRunFrame(kind: string): FrameUnwinder | undefined {
  return frames.get(kind)
}
