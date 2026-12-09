import type { ComponentType } from 'react'
import type { ZoneMoodPreset } from '@shared/game/components/zone/ZoneAtmosphere'
import type { Catalog, EntityRecord } from '@shared/game/core'
import type { WorldMutation } from '@shared/game/mutations'
import type { GameSave } from '@shared/game/save'
import type { Storyboard, StoryboardPresentation, StoryboardRunResult, StoryNode } from '@shared/game/storyboards'
import type { StoryboardRunRef } from '@shared/game/storyboards/run'
import type { StageDayPhase } from '../stageVisuals'
import type { StoryboardEngine } from './StoryboardEngine'

export interface ChatStoryboardHandoff {
  title: string
  agentId?: string
  style?: string
  attachRefs?: string[]
  directorNotes?: string[]
  openingPrompt?: string
  chronicle: string[]
  includeChronicle: boolean
  newSession: boolean
}

export interface StoryboardRunnerProps {
  world: string
  storyboardId: string
  /** Show a run the engine already has going instead of starting one for `storyboardId`. */
  run?: StoryboardRunRef | null
  /** Optional inline Storyboard object; when provided, runs directly without loading `storyboardId` from disk. */
  board?: Storyboard | null
  /** Optional callback when an inline board's art is updated mid-scene. */
  onSaveBoard?: (next: Storyboard) => void
  sessionId?: string | null
  save: GameSave | null
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase?: StageDayPhase
  initialVars?: Record<string, string | number | boolean> | null
  /** Begin at this node instead of the board's entry node (editor test runs). */
  startNodeId?: string | null
  /** Drop any run of this board still waiting and start fresh from the saved board (editor test runs). */
  restart?: boolean
  /** Changing this restarts the run even when the board stays the same (pressing Test again). */
  launchKey?: string | number
  mode?: StoryboardPresentation
  onComplete?: (result: StoryboardRunResult) => void
  onChatHandoff?: (handoff: ChatStoryboardHandoff) => void
  onCancel?: () => void
  onFinish: () => void
}

export type BranchStatus = 'pass' | 'fail'

export interface MoodScopeState {
  preset?: ZoneMoodPreset
  strength?: number
}

export interface SkillCheckResult {
  passed: boolean
  total: number
  roll: number
  bonus: number
  label: string
  dc: number
  opposed?: {
    name: string
    label: string
    roll: number
    bonus: number
    total: number
  }
}

export interface ChatContextState {
  agentId?: string
  style?: string
  attachRefs: string[]
  directorNotes: string[]
}

export interface HostState {
  world: string
  storyboardId: string
  run?: StoryboardRunRef | null
  board?: Storyboard | null
  onSaveBoard?: (next: Storyboard) => void
  sessionId: string | null
  save: GameSave | null
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase: StageDayPhase
  startNodeId?: string | null
  restart?: boolean
  onComplete?: (result: StoryboardRunResult) => void
  onChatHandoff?: (handoff: ChatStoryboardHandoff) => void
  onCancel?: () => void
  onFinish: () => void
}

export interface ContinuationFrame {
  /** Self-contained unwind callback owned by the node that pushed this frame. */
  unwind: (status: BranchStatus, ctx: ExecutionContext, step: UnwindStep) => boolean
  /** Marks a sub-graph boundary so return/output nodes know to unwind instead of exiting. */
  isSubGraph?: boolean
}

export interface StepControl {
  advance(port: string, status?: BranchStatus): void
  goto(nodeId: string): void
  unwind(status: BranchStatus): void
  halt(): void
}

export interface UnwindStep {
  goto(nodeId: string): boolean
  passStatus(nextStatus: BranchStatus): boolean
}

export interface ExecutionContext {
  readonly host: HostState
  readonly effectiveWorld: string
  readonly isStandalone: boolean
  readonly board: Storyboard
  readonly stack: ContinuationFrame[]
  readonly shuffleBags: Record<string, string[]>
  readonly chatContext: ChatContextState
  readonly activeMoodScope: MoodScopeState | null
  readonly activeWeather: string | null
  latestAtmosphere: StoryboardRunResult['atmosphere']
  getMergedFlags(): Record<string, string | number | boolean>
  getLocalFlags(): Record<string, string | number | boolean>
  replaceLocalFlags(next: Record<string, string | number | boolean>): void
  setFlagValue(key: string, value: string | number | boolean | null): void
  setBoard(next: Storyboard): void
  setActiveMoodScope(next: MoodScopeState | null): void
  setActiveWeather(next: string | null): void
  recordBeat(line: string): void
  addEntityRef(ref: string): void
  fireChatHandoff(node?: StoryNode): void
  completeAndExit(): void
  /** Marks completion without firing `onFinish` (`setExplore`), for nodes transitioning Play View directly into Shop/Dialogue/Meta/Stage. */
  completeForHandoff(): void
  runSideEffect(node: StoryNode): Promise<void>
}

export interface StageProps {
  node: StoryNode
  engine: StoryboardEngine
  world: string
  isStandalone: boolean
  save?: GameSave | null
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase: StageDayPhase
  mergedFlags: Record<string, string | number | boolean>
  activeMoodScope: MoodScopeState | null
  activeWeather?: string | null
}

export interface StoryNodeDef {
  kind: StoryNode['kind']
  execute?: (node: StoryNode, ctx: ExecutionContext, step: StepControl) => void | Promise<void>
  runEffect?: (node: StoryNode, ctx: ExecutionContext) => void | Promise<void>
  Stage?: ComponentType<StageProps>
}

export interface EngineSnapshot {
  /** The engine run this screen is showing, once it has one. */
  runRef: StoryboardRunRef | null
  board: Storyboard | null
  currentNode: StoryNode | null
  stepTick: number
  localFlags: Record<string, string | number | boolean>
  activeMoodScope: MoodScopeState | null
  activeWeather: string | null
}

export { actorHasComponentOrItem, applyVarOperation, readActorStat } from '@shared/game/storyboards/actorChecks'

export function applyStandaloneFlagMutations(
  mutations: WorldMutation[],
  setFlagValue: (key: string, value: string | number | boolean | null) => void
): void {
  for (const m of mutations) {
    if ('flag' in m) {
      setFlagValue(m.flag, 'value' in m ? (m.value ?? true) : null)
    }
  }
}
