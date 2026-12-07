import type { ComponentType } from 'react'
import { Equipment, Inventory, Item, Progression, recordHealth, recordStat, resourcesOf } from '@shared/game/components'
import type { ZoneMoodPreset } from '@shared/game/components/zone/ZoneAtmosphere'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import type { WorldMutation } from '@shared/game/mutations'
import type { GameSave } from '@shared/game/save'
import type { Storyboard, StoryboardPresentation, StoryboardRunResult, StoryNode } from '@shared/game/storyboards'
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
  board?: Storyboard | null
  onSaveBoard?: (next: Storyboard) => void
  sessionId: string | null
  save: GameSave | null
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase: StageDayPhase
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
  board: Storyboard | null
  currentNode: StoryNode | null
  stepTick: number
  localFlags: Record<string, string | number | boolean>
  activeMoodScope: MoodScopeState | null
  activeWeather: string | null
}

// ── Shared pure helpers ──

export function actorHasComponentOrItem(
  game: EntityRecord | null,
  catalog: Catalog | null,
  compType?: string,
  itemId?: string
): boolean {
  if (!compType && !itemId) return true
  if (!game) return false
  const hasComp = !compType || game.comps.some((c) => c.type === compType)
  if (!catalog) return hasComp && !itemId
  const ent = GameEntity.fromRecord(game, catalog)
  const bag = ent.comp(Inventory)?.items ?? []
  const worn = ent.comp(Equipment)?.comps ?? []
  const allItems = [...bag, ...worn]
  const compOk = !compType || hasComp || allItems.some((item) => item.comps.some((c) => c.type === compType))
  const itemOk = !itemId || allItems.some((item) => item instanceof Item && item.id === itemId)
  return compOk && itemOk
}

const STAT_READERS = new Map<string, (game: EntityRecord, catalog: Catalog) => number>([
  [
    'hp_pct',
    (game, catalog) => {
      const hp = recordHealth(game, catalog)
      return hp ? Math.round((hp.cur / Math.max(1, hp.max)) * 100) : 0
    }
  ],
  ['gold', (game, catalog) => GameEntity.fromRecord(game, catalog).comp(Inventory)?.gold ?? 0],
  ['level', (game, catalog) => GameEntity.fromRecord(game, catalog).comp(Progression)?.level ?? 1],
  ['xp', (game, catalog) => GameEntity.fromRecord(game, catalog).comp(Progression)?.xp ?? 0]
])

export function readActorStat(game: EntityRecord | null, catalog: Catalog | null, statKey: string): number {
  const key = statKey.trim()
  if (!key || !game || !catalog) return 0
  const builtin = STAT_READERS.get(key)
  if (builtin) return builtin(game, catalog)
  const ent = GameEntity.fromRecord(game, catalog)
  const res = resourcesOf(ent).find((r) => r.stat === key || r.label.toLowerCase() === key.toLowerCase())
  if (res) return res.current
  return recordStat(game, catalog, key) ?? 0
}

type VarOpFn = (
  copy: Record<string, string | number | boolean>,
  key: string,
  rawValue: string
) => string | number | boolean | null

const parseScalar = (rawValue: string): string | number | boolean => {
  const trimmed = rawValue.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed !== '' && Number.isFinite(Number(trimmed))) return Number(trimmed)
  return trimmed
}

const VAR_OPS = new Map<string, VarOpFn>([
  [
    'clear',
    (copy, key) => {
      delete copy[key]
      return null
    }
  ],
  [
    'toggle',
    (copy, key) => {
      const toggled = !Boolean(copy[key])
      copy[key] = toggled
      return toggled
    }
  ],
  [
    'add',
    (copy, key, raw) => {
      const result = (Number(copy[key]) || 0) + (Number(raw) || 0)
      copy[key] = result
      return result
    }
  ],
  [
    'sub',
    (copy, key, raw) => {
      const result = (Number(copy[key]) || 0) - (Number(raw) || 0)
      copy[key] = result
      return result
    }
  ],
  [
    'set',
    (copy, key, raw) => {
      const parsed = parseScalar(raw)
      copy[key] = parsed
      return parsed
    }
  ]
])

export function applyVarOperation(
  prev: Record<string, string | number | boolean>,
  varName: string,
  varOp: NonNullable<StoryNode['data']['varOp']> | undefined,
  rawValue: string
): { next: Record<string, string | number | boolean>; writtenValue: string | number | boolean | null } {
  const copy = { ...prev }
  const fn = VAR_OPS.get(varOp ?? 'set') ?? VAR_OPS.get('set')!
  const writtenValue = fn(copy, varName, rawValue)
  return { next: copy, writtenValue }
}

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
