import type { GameEntity } from '../core'
import type { ComponentDef } from '../core/registry'
import type { WorldMutation } from '../mutations'
import type { Storyboard, StoryNode } from '../storyboards'

export interface HeadlessGraphContext {
  flags?: Record<string, string | number | boolean>
  factions?: { id: string; defaultStance?: string; power?: number }[]
  weather?: string
  dayPhase?: string
  nowSeconds?: number
  /** Optional resolver so background graphs can invoke nested `sub_storyboard` graphs with `subInputs` & `nodeOverrides`. */
  resolveSubGraph?: (id: string) => Storyboard | null
  /** The acting entity, so condition nodes that read stats, items, buffs or traits can be evaluated. */
  self?: GameEntity
  /** When false (default when caller applies `mutations`), `grant_reward` emits `grant_item` mutation only and skips duplicate `action.giveItem` effect. */
  emitItemEffects?: boolean
  /** Internal recursion depth guard. */
  depth?: number
}

export interface HeadlessClockOp {
  restKind: 'none' | 'short' | 'long'
  minutes: number
  source: string
}

export interface HeadlessGraphResult {
  effects: ComponentDef[]
  mutations: WorldMutation[]
  clockOps: HeadlessClockOp[]
  flags: Record<string, string | number | boolean>
  log: string[]
}

export type BranchStatus = 'pass' | 'fail'

export type Frame =
  | { kind: 'sequence'; nodeId: string; nextIndex: number; maxBranches: number }
  | { kind: 'selector'; nodeId: string; nextIndex: number; maxBranches: number }
  | { kind: 'repeater'; nodeId: string; remaining: number; whileFlag: string }
  | { kind: 'inverter' }
  | { kind: 'force_result'; status: BranchStatus }

export interface HeadlessRuntime {
  readonly board: Storyboard
  readonly ctx: HeadlessGraphContext
  readonly effects: ComponentDef[]
  readonly mutations: WorldMutation[]
  readonly clockOps: HeadlessClockOp[]
  readonly flags: Record<string, string | number | boolean>
  readonly log: string[]
  readonly emitItemEffects: boolean
  readonly stack: Frame[]
  readonly shuffleUsed: Map<string, Set<string>>
  advance(from: StoryNode, port: string, status?: BranchStatus): StoryNode | null
  unwind(status: BranchStatus): StoryNode | null
  runLeaf(node: StoryNode): void
  runSubGraph(sub: Storyboard, subCtx: HeadlessGraphContext): HeadlessGraphResult
}

export type HeadlessLeafHandler = (node: StoryNode, rt: HeadlessRuntime) => void
export type HeadlessStepHandler = (node: StoryNode, rt: HeadlessRuntime) => StoryNode | null
