import type { ConditionDef } from '../core/conditions'
import type { ConditionLeafKind } from '../rules/conditions'
import type { ZoneMoodPreset } from '../components/zone/ZoneAtmosphere'
import type { WorldMutation } from '../mutations'

export type StoryboardTriggerMode = 'manual' | 'new_save' | 'enter_place' | 'enter_region' | 'on_flag'

export interface StoryboardTrigger {
  on: StoryboardTriggerMode
  refId?: string
  once?: boolean
}

export type StoryNodeCategory = 'composite' | 'decorator' | 'condition' | 'leaf'
export type StoryNodeContext = 'chat' | 'world' | 'meta_event' | 'trigger'
export type StoryboardPresentation = 'stage' | 'inline'
export type StoryboardStarterKind = 'prelude' | 'decision' | 'action' | 'blank'

export interface StoryCardSwap {
  give?: string[]
  take?: string[]
}

export type StoryInputFieldKind = 'text' | 'number' | 'boolean' | 'art' | 'textarea' | 'sheet'

export interface StoryboardInputParam {
  key: string
  label: string
  kind: 'text' | 'number' | 'boolean' | 'art'
  defaultValue?: string
}

export interface ExposableFieldSpec {
  key: string
  label: string
  kind: StoryInputFieldKind
}

export type StoryboardHandoffTarget = 'current' | 'chat_default' | 'chat_tabletop' | 'chat_cinema' | 'play_view'

export type StoryboardHandoffSendMode = 'send' | 'draft' | 'open_only'

/** Universal Caller-Owned Result Packet emitted whenever any Storyboard completes. */
export interface StoryboardRunResult {
  storyboardId: string
  title: string
  chronicle: string[]
  vars: Record<string, string | number | boolean>
  directive?: string
  includeChronicle: boolean
  agentId?: string
  style?: string
  attachRefs?: string[]
  directorNotes?: string[]
  /** Whether a chat handoff should start a fresh session or continue the active chat. */
  newSession?: boolean
  /** Destination window/view chosen on the `chat_handoff` node (Default, Tabletop, Cinema Chat, or Play View). */
  targetView?: StoryboardHandoffTarget
  /** Target World ID when `targetView === 'play_view'`. */
  targetWorldId?: string
  /** Optional starting/destination Place key when handing off into Play View. */
  targetPlaceKey?: string
  /** How the opening prompt/chronicle should be delivered upon entering Chat View. */
  handoffSendMode?: StoryboardHandoffSendMode
  /** Latest atmosphere state shifted during this storyboard (weather, mood glow, ambient track). */
  atmosphere?: {
    weather?: string | null
    moodPreset?: ZoneMoodPreset | null
    moodStrength?: number
    ambientTrack?: string | null
  }
  cancelled?: boolean
}

export type StoryCompareOp = 'is_set' | 'is_unset' | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains'

export interface StorySwitchCase {
  id: string
  label: string
  op: StoryCompareOp
  value: string
}

export interface StoryWeightedOption {
  id: string
  label: string
  weight: number
}

export interface StoryConditionRule {
  flag: string
  op: StoryCompareOp
  expected: string
}

/** One page of a multi-beat narration node: prose with its own optional art. */
export interface StoryBeat {
  id: string
  text: string
  /** Art swapped in behind this beat; falls back to the node's own backdrop. */
  image?: string
}

/** Slow film-style drift applied to a presentation node's backdrop while it holds the stage. */
export type StageCameraMove = 'none' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'drift_up'

export interface StoryDialogueLine {
  id: string
  speakerSheet?: string
  speakerName?: string
  speakerImage?: string
  standeeSide?: 'left' | 'center' | 'right'
  image?: string
  text: string
}

export type StoryVarOpKind = 'set' | 'toggle' | 'clear' | 'add' | 'sub'

export interface StoryVarOp {
  varName: string
  varOp: StoryVarOpKind
  varValue: string
}

export interface StoryScrollChoice {
  id: string
  label: string
  /** Optional art for this option, shown by layouts that illustrate their choices. */
  image?: string
  /** Optional check ID rolled via `dndChecks` / catalog checks (creates separate `pass` and `fail` output ports!). */
  checkId?: string
  dc?: number
  /** Optional story flag that must be truthy for this choice to appear. */
  requireFlag?: string
  /** Optional ECS component type the player (or a carried item) must possess to unlock this choice. */
  requireComponent?: string
  /** Optional atomic mutations fired immediately when picking this choice (or passing its check). */
  mutations?: WorldMutation[]
  /** Optional text shown inline if this choice ends without a connected next node. */
  outcomeText?: string
}

/** One node per shared condition kind; `all` / `any` / `not` are the graph's own Sequence / Selector / Inverter. */
export type ConditionNodeKind = `cond_${ConditionLeafKind}`

export type StoryNodeKind =
  | ConditionNodeKind
  // 1. COMPOSITES (multi-branch control flow)
  | 'sequence'
  | 'selector'
  | 'switch_var'
  | 'random_branch'
  | 'shuffle_bag'
  | 'parallel'
  | 'sub_storyboard'
  // 2. DECORATORS (single-child wrappers & modifiers)
  | 'gate'
  | 'inverter'
  | 'once'
  | 'repeater'
  | 'chance'
  | 'delay'
  | 'force_result'
  | 'mood_scope'
  | 'cooldown'
  // 3. CONDITIONS (pure evaluators -> True / False)
  | 'branch'
  | 'compound_check'
  | 'skill_check'
  | 'has_component'
  | 'stat_check'
  | 'location_check'
  | 'time_weather_check'
  | 'faction_check'
  | 'actor_status_check'
  // 4. LEAFS — Shared (Chat + World + Meta-Event)
  | 'curtain'
  | 'title_card'
  | 'narration'
  | 'scene_line'
  | 'story_scroll'
  | 'player_input'
  | 'character_setup'
  | 'card_draw'
  | 'card_swap'
  | 'set_var'
  | 'audio_cue'
  | 'atmosphere'
  | 'chat_context'
  | 'chat_handoff'
  | 'chronicle_note'
  // 5. LEAFS — World, Meta-Event & Headless Trigger Effects
  | 'move_actor'
  | 'dialogue'
  | 'meta_event'
  | 'world_mutation'
  | 'travel_map'
  | 'advance_clock'
  | 'grant_reward'
  | 'faction_shift'
  | 'unlock_knowledge'
  | 'spawn_entity'
  | 'trigger_damage'
  | 'trigger_heal'
  | 'trigger_buff'
  | 'trigger_loot'
  | 'trigger_combat'

export interface StoryNodeData {
  // Composite fields
  branchCount?: number
  cases?: StorySwitchCase[]
  options?: StoryWeightedOption[]
  storyboardId?: string
  /** Per-call-site input variable values passed into a `sub_storyboard` (supports parent `{{var}}` interpolation). */
  subInputs?: Record<string, string>
  /** Per-call-site field overrides applied to specific child nodes inside a `sub_storyboard` (`childNodeId -> { fieldKey: value }`). */
  nodeOverrides?: Record<string, Record<string, string | number | boolean>>
  // Decorator fields
  onceKey?: string
  repeatCount?: number
  whileFlag?: string
  percent?: number
  forceStatus?: 'pass' | 'fail'
  cooldownKey?: string
  cooldownMinutes?: number
  // Condition fields
  flag?: string
  op?: StoryCompareOp
  expected?: string
  logicOp?: 'and' | 'or' | 'not'
  condition?: ConditionDef
  rules?: StoryConditionRule[]
  checkId?: string
  dc?: number
  critBranches?: boolean
  requireComponent?: string
  statKey?: string
  threshold?: number
  regionKey?: string
  dayPhase?: 'dawn' | 'day' | 'dusk' | 'night' | ''
  factionId?: string
  stance?: string
  minPower?: number
  actorStatus?: 'alive' | 'dead' | 'in_party' | 'present'
  // Curtain / Title / Delay
  curtainMode?: 'fade_black' | 'fade_in' | 'hold'
  durationMs?: number
  caption?: string
  // Narration, Story Scroll & Visual Novel Standee
  text?: string
  /** Optional multi-beat pages for `narration` nodes over a shared backdrop/mood. */
  beats?: StoryBeat[]
  image?: string
  /** Optional framing art drawn around a presentation node's own panel. */
  frameImage?: string
  /** Foreground art laid over the backdrop — fog, rain glass, a crest on a title card. */
  overlayImage?: string
  /** Which registered layout this presentation node draws itself with. */
  layout?: string
  /** Registered transition played as this node takes the stage. */
  enterFx?: string
  enterMs?: number
  /** Registered transition played as this node leaves the stage. */
  exitFx?: string
  exitMs?: number
  /** Cinematic bars across the top and bottom of the stage. */
  letterbox?: boolean
  /** Slow backdrop drift while this node holds the stage. */
  cameraMove?: StageCameraMove
  /** Continue on its own after this many ms; unset or 0 waits for the player. */
  autoAdvanceMs?: number
  /** Reveal prose a character at a time, Visual Novel style. */
  typewriter?: boolean
  /** Milliseconds per character while `typewriter` is on. */
  typeSpeedMs?: number
  moodPreset?: ZoneMoodPreset
  ambientTrack?: string
  subtitle?: string
  choices?: StoryScrollChoice[]
  allowDmImprov?: boolean
  /** Character Sheet the speaker is read from when a line names no speaker of its own. */
  speakerSheet?: string
  speakerName?: string
  speakerImage?: string
  standeeSide?: 'left' | 'center' | 'right'
  /** Optional multi-line Visual Novel script for `scene_line` nodes (plays line-by-line before exiting Next). */
  lines?: StoryDialogueLine[]
  // Player Input & Set Variable
  varName?: string
  varOp?: StoryVarOpKind
  varValue?: string
  /** Optional batch variable operations for `set_var` nodes. */
  varOps?: StoryVarOp[]
  inputMode?: 'text' | 'choices' | 'slider'
  choiceOptions?: string[]
  min?: number
  max?: number
  // Card / Repo Draw & Card Swap
  deckKind?: 'repo' | 'deck'
  sourceId?: string
  drawCount?: number
  cardSwap?: StoryCardSwap
  // Headless Trigger Effect Leafs
  damageAmount?: string
  damageType?: string
  healAmount?: string
  lootTableId?: string
  // Audio Cue
  audioAction?: 'play' | 'stop'
  // Character Setup
  allowPresets?: boolean
  allowAgentSynthesis?: boolean
  promptPlaceholder?: string
  // Move Actor / Travel / Spawn
  actorRef?: string
  placeKey?: string
  mapId?: string
  targetX?: number
  targetY?: number
  travelMinutes?: number
  monsterId?: string
  count?: number
  // Dialogue
  speakerRef?: string
  openingLine?: string
  handoffToDm?: boolean
  // Meta-Event
  eventId?: string
  autoBegin?: boolean
  // World Mutation & Atmosphere
  mutations?: WorldMutation[]
  weather?: string
  moodStrength?: number
  clockAdvanceMinutes?: number
  restKind?: 'none' | 'short' | 'long'
  // Grant Reward / Faction Shift / Unlock Knowledge
  itemId?: string
  quantity?: number
  gold?: number
  xp?: number
  buffId?: string
  reason?: string
  powerDelta?: number
  boardMessage?: string
  knowledgeKey?: string
  // Chat Context & Chat Handoff
  agentId?: string
  style?: string
  attachRefs?: string[]
  directorNote?: string
  openingPrompt?: string
  includeChronicle?: boolean
  newSession?: boolean
  targetView?: StoryboardHandoffTarget
  targetWorldId?: string
  handoffSendMode?: StoryboardHandoffSendMode
}

export interface StoryNode {
  id: string
  kind: StoryNodeKind
  title: string
  x: number
  y: number
  /** Optional list of field keys on this node pinned/exposed so parent `Sub-Graph` nodes surface them directly for per-instance overrides. */
  exposedFields?: string[]
  data: StoryNodeData
}

export interface StoryEdge {
  id: string
  fromNodeId: string
  fromPort: string
  toNodeId: string
  label?: string
}

export interface Storyboard {
  id: string
  worldId: string
  title: string
  description: string
  tags?: string[]
  /** Preferred UI presentation when run interactively in Chat (`stage` = full comic stage, `inline` = compact in-thread card). */
  presentation?: StoryboardPresentation
  /** Explicit typed input parameters exposed when this board is reused as a Sub-Graph or called by an agent. */
  inputs?: StoryboardInputParam[]
  trigger: StoryboardTrigger
  entryNodeId: string
  nodes: StoryNode[]
  edges: StoryEdge[]
  updatedAt: number
}

export interface StoryPortSpec {
  id: string
  label: string
  tone: 'default' | 'ok' | 'alert' | 'accent' | 'cyan'
}

export interface StoryNodeCatalogEntry {
  kind: StoryNodeKind
  category: StoryNodeCategory
  contexts: readonly StoryNodeContext[]
  label: string
  badge: string
  description: string
  tone: 'default' | 'ok' | 'alert' | 'accent' | 'cyan'
  /** Takes over the stage when it runs, so it owns art, a layout and enter/exit transitions. */
  stage?: boolean
  defaultData: () => StoryNodeData
}
