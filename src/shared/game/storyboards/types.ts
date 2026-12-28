import type { EditableBoardKind } from '../../boards/boardIdentity'
import type { ConditionDef } from '../core/conditions'
import type { ConditionLeafKind } from '../rules/conditions'
import type { ZoneMoodPreset } from '../components/zone/ZoneAtmosphere'
import type { WorldMutation } from '../mutations'
import type { SfxCue, StageAudioPatch } from '../../audio'
import type { GraphProperty } from '../../graphTypes/properties'
import type { StageCamera } from '../../stageCamera'
import type { Backdrop, PermissionMode, ThinkingLevel, ToolChoiceMode } from '../../types'
import type { VisualEffectInstance } from '../../visualEffects/types'
import type { ExportFields } from './exports'
import type { StageTextReveal } from './linePacing'
import type { StageProp, StageTextLayout } from './stageElements'

export type StoryboardTriggerMode = 'manual' | 'new_save' | 'enter_place' | 'enter_region' | 'voyage_segment' | 'arrive' | 'on_flag'

export interface StoryboardTrigger {
  on: StoryboardTriggerMode
  refId?: string
  /** Named World Signals this Logic Board listens to (e.g. `lever_pulled`, `alarm_raised`). */
  signals?: string[]
  once?: boolean
}

export type StoryNodeCategory = 'composite' | 'decorator' | 'condition' | 'leaf'
export type AgentWantsBack = 'text' | 'choices' | 'fields' | 'create' | 'task'
export type AgentWantFieldKind = 'text' | 'number' | 'boolean' | 'entry'

/** One value an `agent_turn` asks the agent to fill in. */
export interface AgentWantField {
  key: string
  label?: string
  kind: AgentWantFieldKind
  /** For `entry`: the kind of entry to link, such as `sheet`, `item` or `place`. */
  entryKind?: string
}

/** A choice an agent offered back to a board, in the shape `story_scroll` takes its options in. */
export interface AgentChoice {
  label: string
  checkId?: string
  dc?: number
  chancePercent?: number
  outcomeText?: string
}
export type StoryboardPresentation = 'stage' | 'inline'
export type TargetWorldMode = 'running' | 'specific'
export type StoryboardStarterKind =
  | 'prelude'
  | 'agent_char_forge'
  | 'decision'
  | 'action'
  | 'portal'
  | 'trap'
  | 'shop'
  | 'outcome'
  | 'blank'

export interface StoryboardViewport {
  x: number
  y: number
  zoom: number
  lastSelectedNodeId?: string
}

export type StoryNodeOverridePatch = Partial<StoryNodeData> & { title?: string }

export interface StoryCardSwap {
  give?: string[]
  take?: string[]
}

export type StoryInputFieldKind =
  | 'text'
  | 'number'
  | 'boolean'
  | 'art'
  | 'textarea'
  | 'sheet'
  | 'actor'
  | 'actor_multi'
  | 'flag'
  | 'check'
  | 'item'
  | 'buff'
  | 'damage_type'
  | 'stat'
  | 'component'
  | 'place'
  | 'region'
  | 'map'
  | 'world'
  | 'faction'
  | 'stance'
  | 'event'
  | 'loot_table'
  | 'monster'
  | 'repo_or_deck'
  | 'audio'
  | 'weather'
  | 'agent'

export type StoryboardInputParamKind =
  | 'text'
  | 'number'
  | 'boolean'
  | 'art'
  | 'actor'
  | 'item'
  | 'place'
  | 'region'
  | 'faction'

export interface StoryboardInputParam {
  key: string
  label: string
  kind: StoryboardInputParamKind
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
/** Optional per-chat settings applied when a Launch Chat (`chat_handoff`) node opens a chat destination. */
export interface StoryboardChatSettings {
  thinking?: ThinkingLevel
  reasoningStyle?: string
  toolChoice?: ToolChoiceMode
  permissionMode?: PermissionMode
  incognito?: boolean
  dmMode?: boolean
}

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
  /** When handing off to Play View: open New Adventure setup pre-seeded, or enter an existing save. */
  playHandoffMode?: 'enter_save' | 'new_adventure'
  /** Optional Character Sheet ID to pre-select as protagonist / user character when handing off. */
  playerSheetId?: string
  /** Whether the handoff explicitly sets, unsets, or preserves the user's character for this chat session. */
  userCharacterMode?: 'default' | 'set' | 'unset'
  /** Whether the handoff explicitly sets, unsets, or preserves the agent's character for this chat session. */
  agentCharacterMode?: 'default' | 'set' | 'unset'
  /** Optional Character Sheet ID to bind as the agent's character for this chat session. */
  agentSheetId?: string
  /** Existing live chat session created/used by `agent_turn` nodes during this board run. */
  sessionId?: string
  /** How the first message should be delivered upon entering Chat View. */
  handoffSendMode?: StoryboardHandoffSendMode
  /** Where the agent prompt override goes relative to the agent's own system prompt. */
  promptMode?: AgentPromptMode
  /** Agent prompt override text (already interpolated): node prompt text, then the Return Directive. */
  agentPrompt?: string
  /** First chat message sent as the user on arrival (already interpolated). */
  openingMessage?: string
  /** Optional per-chat settings to apply on arrival (when target is a chat view). */
  chatSettings?: StoryboardChatSettings
  /** Whether Launch Chat keeps, sets, or clears the chat's background (when target is a chat view). */
  chatBackdropMode?: 'keep' | 'set' | 'clear'
  /** Background definition applied when `chatBackdropMode === 'set'`. */
  chatBackdrop?: Backdrop | null
  /** Optional World Place Stage ref (`@world:<worldId>/place/<placeKey>`) applied to the destination chat on arrival. */
  chatPlaceStageRef?: string
  /** Latest atmosphere state shifted during this storyboard (weather, mood glow, visual effects, audio, camera). */
  atmosphere?: {
    weather?: string | null
    moodPreset?: ZoneMoodPreset | null
    moodStrength?: number
    ambientTrack?: string | null
    effects?: VisualEffectInstance[]
    audio?: StageAudioPatch
    camera?: StageCamera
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

/** Slow film-style drift applied to a presentation node's backdrop while it holds the stage. */
export type StageCameraMove = 'none' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'drift_up' | 'drift_down' | 'handheld'

export type StageSlotSide = 'left' | 'center' | 'right' | 'back_left' | 'back_center' | 'back_right'

export interface SceneCastMember {
  id: string
  /** Optional linked Character Sheet or World NPC id; omit for non-character speakers. */
  sheetId?: string
  /** Display name (overrides sheet title when set, or primary name for non-character speakers). */
  name: string
  /** Optional portrait override or standalone portrait for non-character speakers (omit for portraitless voice). */
  portrait?: string
  /** Default stage slot when this cast member speaks. */
  defaultSide: StageSlotSide
}

/**
 * A stage direction for a cast member who is not speaking on this line: they step onto (or move to) `side`, or,
 * already standing there, just change expression or flips. They stay (like a speaker) until they exit, the stage is
 * cleared or a new Beat resets it. Speaker fields are filled in when lines are resolved.
 */
/** A stage character's look: expression, flips and avatar Motion (unset = sheet's own). */
export interface StageLook {
  expression?: string
  flipX?: boolean
  flipY?: boolean
  motion?: number
}

export interface StageEntrance {
  castId: string
  side: StageSlotSide
  /** Expression / mood from this line on (held from earlier lines when omitted). */
  expression?: string
  flipX?: boolean
  flipY?: boolean
  /** Avatar Motion (mood movement strength) from this line on; held from earlier lines, else the sheet's own. */
  motion?: number
  /** This direction's expression, flips and Motion last for this line only; the character then goes back to their earlier look. */
  lookOnce?: boolean
  /** Resolved: the look to go back to after a `lookOnce` line. */
  lookAfter?: StageLook
  speakerSheet?: string
  speakerName?: string
  speakerImage?: string
}

export interface StoryDialogueLine {
  id: string
  /** Stage directions: cast members who enter (or move to) a slot on this line without speaking. */
  stageEnters?: StageEntrance[]
  /** Optional reference to a `SceneCastMember.id` in `node.data.cast`. */
  castId?: string
  speakerSheet?: string
  speakerName?: string
  speakerImage?: string
  /** Optional expression / mood state key resolved against the speaker's Character Sheet `expressions` map (e.g. `happy`, `angry`, or custom). */
  speakerExpression?: string
  /** Mirror/flip this speaker's standee horizontally or vertically on this line. */
  speakerFlipX?: boolean
  speakerFlipY?: boolean
  /** The speaker's avatar Motion (mood movement strength) from this line on; held from earlier lines, else the sheet's own. */
  speakerMotion?: number
  /** The speaker's expression, flips and Motion last for this line only; they then go back to their earlier look. */
  speakerLookOnce?: boolean
  /** Resolved: the look the speaker goes back to after a `speakerLookOnce` line. */
  speakerLookAfter?: StageLook
  standeeSide?: StageSlotSide
  /** Starts a new theatrical Beat section on this line (resets stage from prior Beat unless `beatKeepStage` is true). */
  beatStart?: boolean
  /** Optional display label for this Beat section (e.g. "Lyra Intro", "Alistair Intro"). */
  beatTitle?: string
  /** When true on a `beatStart`, preserves standing characters, camera, and continuous FX from the previous Beat. */
  beatKeepStage?: boolean
  /** Beat-scoped continuous visual effects (e.g. vignette, rain, noir) applied across the entire Beat. */
  beatEffects?: VisualEffectInstance[]
  /** Marks a pure Stage Cue beat (plays VFX/SFX/camera/backdrop cut without showing a dialogue box). */
  cueOnly?: boolean
  /** Hold timing for a `cueOnly` beat: `-1` = wait for click/Space (no timer), `0` = instant (apply & flow straight into next line), `> 0` = auto-advance after ms. */
  cueHoldMs?: number
  /** Optional stage slots cleared/dismissed on this line (character exits stage). */
  exitSlots?: StageSlotSide[]
  /** When true, dismisses all characters currently standing on stage before this line. */
  clearStage?: boolean
  image?: string
  /** Optional per-line camera framing/motion smoothly gliding from the prior line (persists across the Beat until changed/reset). */
  camera?: StageCamera
  /** Explicitly resets the stage camera back to Wide Shot / scene default on this line or cue. */
  cameraReset?: boolean
  /** Optional per-line visual effects: continuous effects (vignette, rain, lighting) persist for the rest of the Beat; one-shot impacts fire once on this line. */
  effects?: VisualEffectInstance[]
  /** Optional continuous effect IDs to turn off starting on this line/cue. */
  removeEffects?: string[]
  /** When true, clears all active continuous Beat/scene visual effects starting on this line/cue. */
  clearEffects?: boolean
  /** Optional one-shot sound effects triggered on this line. */
  sfx?: SfxCue[]
  /** Optional 3-channel audio patch triggered when reaching this line. */
  audio?: StageAudioPatch
  /** Optional per-line text box position/style override. */
  textLayout?: StageTextLayout
  /** How this line's text arrives (overrides the scene's reveal). */
  reveal?: StageTextReveal
  /** Dramatic beat of silence before the text starts, in ms. */
  pauseBeforeMs?: number
  /** Continue on its own this many ms after the text is shown (overrides the scene; 0 waits for the player). */
  autoAdvanceMs?: number
  /** 1–99: the line is cut off at this share of its text and the next line cuts in. */
  interruptAtPct?: number
  /** Optional stage props added or cued on this line (persist across the Beat until removed). */
  props?: StageProp[]
  /** Optional prop IDs to dismiss starting on this line. */
  removePropIds?: string[]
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
  /** Optional flat percent chance (1–99) rolled instead of a skill check (also creates `pass` and `fail` ports). */
  chancePercent?: number
  /** Optional story flag that must be truthy for this choice to appear. */
  requireFlag?: string
  /** Optional ECS component type the player (or a carried item) must possess to unlock this choice. */
  requireComponent?: string
  /** Optional atomic mutations fired immediately when picking this choice (or passing its check). */
  mutations?: WorldMutation[]
  /** Optional text shown inline and recorded for the agent on pick (or on passing its check/chance). */
  outcomeText?: string
  /** Optional text shown inline and recorded for the agent when this choice's check/chance fails. */
  failOutcomeText?: string
  /** What this choice sends when picked: plain text, an `@kind:id` link, or `{{var}}`. Defaults to the label. */
  outValue?: string
  /** Variable this choice writes its `outValue` into when picked. */
  outVar?: string
}

/** One pickable item on an `option_select` node, tied to an image and/or any entity link. */
export interface StorySelectOption {
  id: string
  label: string
  image?: string
  description?: string
  /** What picking this sends: plain text, an `@kind:id` link (sheet, page, repo…), or `{{var}}`. Defaults to the label. */
  value?: string
}

/** Where an agent prompt override goes relative to the agent's own system prompt. */
export type AgentPromptMode = 'append' | 'prepend' | 'replace'

export type ComicLayoutKind = 'split_2' | 'strip_3' | 'manga_4' | 'splash_3' | 'tall_2'
export type ComicBubbleStyle = 'speech' | 'shout' | 'thought' | 'narration' | 'none'
export type CharacterSplashStyle = 'hades' | 'borderlands' | 'manga'
export type LocationBannerStyle = 'souls' | 'persona' | 'storybook'

export interface StoryComicPanel {
  id: string
  image?: string
  speaker?: string
  text?: string
  bubbleStyle?: ComicBubbleStyle
  /** Kinetic comic/manga sound-effect stamp (e.g. "SLASH!", "BOOM!", "GASP!"). */
  sfxStamp?: string
  /** Optional one-shot audio SFX triggered when this panel reveals. */
  sfx?: SfxCue[]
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
  | 'scene_line'
  | 'story_scroll'
  | 'character_card'
  | 'comic_panel'
  | 'location_banner'
  | 'item_spotlight'
  | 'player_input'
  | 'character_setup'
  | 'character_creator'
  | 'card_draw'
  | 'card_swap'
  | 'set_var'
  | 'audio_cue'
  | 'atmosphere'
  | 'chat_context'
  | 'chat_handoff'
  | 'ensure_model'
  | 'agent_turn'
  | 'chronicle_note'
  | 'option_select'
  // 5. LEAFS — World, Meta-Event & Headless Trigger Effects
  | 'move_actor'
  | 'dialogue'
  | 'meta_event'
  | 'do_verb'
  | 'run_pieces'
  | 'world_mutation'
  | 'travel_map'
  | 'advance_clock'
  | 'grant_reward'
  | 'faction_shift'
  | 'unlock_knowledge'
  | 'spawn_entity'
  | 'open_shop'
  | 'open_stage'
  | 'trigger_damage'
  | 'trigger_heal'
  | 'trigger_buff'
  | 'trigger_loot'
  | 'trigger_combat'
  // 6. LEAFS — Expanded World & Trigger Actions
  | 'update_place'
  | 'update_region'
  | 'set_object_flag'
  | 'toggle_map_layer'
  | 'log_almanac'
  | 'fire_event'
  | 'emit_event'
  | 'control_spawner'
  | 'faction_authority'
  // 7. LEAFS — Character Actions
  | 'char_stat'
  | 'char_inventory'
  | 'char_xp'
  | 'char_mortality'
  | 'char_party'
  | 'char_save_roll'

export interface StoryNodeData {
  // Composite fields
  branchCount?: number
  cases?: StorySwitchCase[]
  options?: StoryWeightedOption[]
  storyboardId?: string
  /** Per-call-site input variable values passed into a `sub_storyboard` (supports parent `{{var}}` interpolation). */
  subInputs?: Record<string, string>
  /** Per-call-site field overrides applied to specific child nodes inside a `sub_storyboard` (`childNodeId -> Partial<StoryNodeData>`). */
  nodeOverrides?: Record<string, StoryNodeOverridePatch>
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
  /** Fixed DC vs opposed check against a creature template (`skill_check`). */
  againstMode?: 'dc' | 'creature'
  creatureId?: string
  creatureCheckId?: string
  hideDc?: boolean
  /** Optional inline agent-facing outcome text recorded on pass / fail. */
  passNote?: string
  failNote?: string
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
  /** Curtain colour (hex); unset uses the theme's shade. */
  curtainColor?: string
  durationMs?: number
  caption?: string
  // Story Scroll & Visual Novel Scene
  text?: string
  image?: string
  /** Optional framing art drawn around a presentation node's own panel. */
  frameImage?: string
  /** Foreground art laid over the backdrop — fog, rain glass, a crest on a title card. */
  overlayImage?: string
  /** Whether this stage node authors its stage inline or inherits from a `World Place`'s canonical `StageSet`. */
  stageSource?: 'inline' | 'place'
  /** Canonical `@world:<worldId>/place/<placeKey>` reference when `stageSource === 'place'`. */
  stagePlaceRef?: string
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
  /** Slow backdrop drift while this node holds the stage (legacy shorthand for `camera.motion`). */
  cameraMove?: StageCameraMove
  /** Full stage camera framing, focal point, zoom, tilt, motion, and ease timing. */
  camera?: StageCamera
  /** Stackable visual effects (atmosphere, lighting, lens, one-shot impacts) for this node. */
  effects?: VisualEffectInstance[]
  /** Optional text/dialogue box placement and presentation style on stage nodes. */
  textLayout?: StageTextLayout
  /** Optional free-placed stage props (images, text signs/callouts, animated gags, or clickable image-wrapped choices). */
  props?: StageProp[]
  /** Continue on its own after this many ms; unset or 0 waits for the player. */
  autoAdvanceMs?: number
  /** Scene-wide default for how each line's text arrives (lines may override). */
  reveal?: StageTextReveal
  /** Older scene switch for a typewriter reveal; read when `reveal` is unset. */
  typewriter?: boolean
  /** Milliseconds per character while `typewriter` is on. */
  typeSpeedMs?: number
  moodPreset?: ZoneMoodPreset
  ambientTrack?: string
  subtitle?: string
  choices?: StoryScrollChoice[]
  /** Variable that receives whichever choice / clickable prop / option was picked (its sent value). */
  choiceVar?: string
  /** `option_select`: the items offered. */
  selectOptions?: StorySelectOption[]
  /** `option_select`: give every option its own output port instead of one `Next`. */
  branchPerOption?: boolean
  /** `option_select`: also list every entry of this Kind (e.g. `sheet`, `page`, `item`) as a card. */
  pickKind?: string
  /** `option_select`: only list `pickKind` entries carrying any of these tags. */
  pickTags?: string[]
  /** `option_select`: `pickKind` entries left out of the list. */
  pickExclude?: string[]
  /** `option_select`: most `pickKind` entries to list (0 / unset = all). */
  pickLimit?: number
  allowDmImprov?: boolean
  /** Character Sheet the speaker is read from when a line names no speaker of its own. */
  speakerSheet?: string
  speakerName?: string
  speakerImage?: string
  /** Optional expression / mood state key resolved against the speaker's Character Sheet `expressions` map (e.g. `happy`, `angry`, or custom). */
  speakerExpression?: string
  /** Mirror/flip this speaker's standee horizontally or vertically on this line. */
  speakerFlipX?: boolean
  speakerFlipY?: boolean
  standeeSide?: StageSlotSide
  /** Scene cast roster for `scene_line` nodes (supports both Character Sheets and custom non-character speakers). */
  cast?: SceneCastMember[]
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
  // Open Shop Leaf
  shopStock?: string[]
  shopTableId?: string
  buyRate?: number
  sellRate?: number
  // Audio Cue & 3-Channel Stage Audio
  audioAction?: 'play' | 'stop'
  /** Unified 3-channel audio patch (music, ambience, and one-shot SFX). */
  audio?: StageAudioPatch
  // Character Setup & Character Sheet Creator Walkthrough
  allowPresets?: boolean
  allowAgentSynthesis?: boolean
  allowSheetWalkthrough?: boolean
  promptPlaceholder?: string
  /** Optional curated list of Character Sheet IDs offered on Character Picker (empty = all vault Character Sheets). */
  presetSheets?: string[]
  /** Optional tag filter: show only Character Sheets matching at least one of these tags (case-insensitive). */
  includeTags?: string[]
  /** Optional blacklist of Character Sheet IDs to exclude from the Character Picker. */
  excludeSheets?: string[]
  /** Optional pinned Character Sheet IDs always surfaced at the front of the Character Picker. */
  pinnedSheets?: string[]
  /** Target binding for Character Picker / Creator: assign as World Player, store into a variable, or recruit into Party. */
  assignTarget?: 'player' | 'variable' | 'party_member'
  targetVarName?: string
  alsoAddToParty?: boolean
  pickerHeading?: string
  pickerActionLabel?: string
  creatorSteps?: ('identity' | 'calling' | 'stats' | 'gear')[]
  // World/Trigger & Character Action Extended Fields
  buffAction?: 'apply' | 'remove' | 'remove_stacks' | 'extend'
  buffStacks?: number
  buffRounds?: number
  statAction?: 'modify' | 'refill'
  statDelta?: string
  inventoryAction?: 'give' | 'take'
  mortalityAction?: 'kill' | 'revive' | 'mark_dead' | 'mark_alive'
  partyAction?: 'recruit' | 'dismiss'
  verb?: string
  pieces?: import('../core').ComponentDef[]
  spawnerId?: string
  spawnerAction?: 'enable' | 'disable' | 'trigger' | 'reset'
  objectId?: string
  layerId?: string
  layerVisible?: boolean
  /** Toggle Map Layer: the object's collision type to set ('' walks over it); unset keeps it. */
  layerCollision?: string
  authorityAction?: 'grant' | 'revoke'
  authorityTitle?: string
  authorityRank?: string
  placeNow?: string
  placeLooks?: string
  regionSummary?: string
  emitEventName?: string
  emitEventPayload?: string
  // Character Splash Card
  splashStyle?: CharacterSplashStyle
  epithet?: string
  traitChips?: string[]
  // Comic / Manga Page
  comicLayout?: ComicLayoutKind
  comicPanels?: StoryComicPanel[]
  revealMode?: 'sequential' | 'all'
  // Location Banner
  bannerStyle?: LocationBannerStyle
  stampMeta?: string
  // Item / Relic Spotlight
  grantItemOnView?: boolean
  // Move Actor / Travel / Spawn
  actorRef?: string
  placeKey?: string
  mapId?: string
  /** The map layer of `mapId` that `targetX`/`targetY` are in (by default, the party's). */
  targetLayer?: string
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
  // Chat Context, Agent Turns & Chat Handoff
  agentId?: string
  modelId?: string
  autoLoadModel?: boolean
  skipIfReady?: boolean
  autoContinue?: boolean
  allowFollowUp?: boolean
  prompt?: string
  outputVar?: string
  outputSheetVar?: string
  /** What an `agent_turn` asks the agent to hand back; `text` is the whole reply, as before. */
  wantsBack?: AgentWantsBack
  /** `fields`: the named, typed values the agent fills in, written to `{{vars}}`. */
  wantFields?: AgentWantField[]
  /** `create`: the kind of entry the agent makes and hands back a ref to. */
  wantCreateKind?: string
  /** `choices`: how many options the agent may offer, 2 by default. */
  wantChoiceCount?: number
  recordToChronicle?: boolean
  style?: string
  attachRefs?: string[]
  directorNote?: string
  openingPrompt?: string
  includeChronicle?: boolean
  newSession?: boolean
  targetView?: StoryboardHandoffTarget
  targetWorldId?: string
  playHandoffMode?: 'enter_save' | 'new_adventure'
  playerSheetRef?: string
  /** Whether `chat_handoff` keeps, explicitly sets, or explicitly unsets the user's character in the target session. */
  userCharacterMode?: 'default' | 'set' | 'unset'
  /** Whether `chat_handoff` keeps, explicitly sets, or explicitly unsets the agent's character in the target session. */
  agentCharacterMode?: 'default' | 'set' | 'unset'
  /** Character Sheet ID (or `{{var}}`) to bind as the agent's character in the target session. */
  agentSheetRef?: string
  handoffSendMode?: StoryboardHandoffSendMode
  /** `chat_handoff`: how the agent prompt override (and Return Directive) goes into the agent's system prompt. */
  promptMode?: AgentPromptMode
  /** `chat_handoff`: extra agent prompt text (supports `{{var}}` & @links). */
  agentPrompt?: string
  /** `chat_handoff`: the first chat message sent as the user on arrival (supports `{{var}}`). */
  openingMessage?: string
  /** `chat_handoff`: optional per-chat settings (thinking, reasoning style, tool choice, permissions, incognito, DM mode). */
  chatSettings?: StoryboardChatSettings
  /** `chat_handoff`: whether to keep, set, or clear the destination chat's background. */
  chatBackdropMode?: 'keep' | 'set' | 'clear'
  /** `chat_handoff`: destination chat background (image, slideshow, colors, dim, camera) when `chatBackdropMode === 'set'`. */
  chatBackdrop?: Backdrop | null
  /** `chat_handoff`: optional World Place Stage ref (`@world:<worldId>/place/<placeKey>`) applied to the destination chat on arrival. */
  chatPlaceStageRef?: string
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
  /** Optional target input port ID (used by Logic Boards for multi-input data/exec wiring). */
  toPort?: string
  label?: string
}

export interface Storyboard {
  id: string
  worldId: string
  /** Explicit board identity: `'storyboard'` (amber, storytelling — unchanged) or `'logic'` (blue, mechanics/outcomes/events). */
  boardKind?: EditableBoardKind
  /** When true on a Logic Board, the Play DM agent may safely invoke it with validated inputs. */
  dmCallable?: boolean
  title: string
  description: string
  tags?: string[]
  /** Preferred UI presentation when run interactively in Chat (`stage` = full comic stage, `inline` = compact in-thread card). */
  presentation?: StoryboardPresentation
  /** Whether World/Trigger actions target the currently running World or a specific World ID. */
  targetWorldMode?: TargetWorldMode
  /** Specific World ID bound when `targetWorldMode === 'specific'`. */
  targetWorldId?: string
  /** Saved graph canvas camera position & zoom persisted in the vault file. */
  viewport?: StoryboardViewport
  /** Explicit typed input parameters exposed when this board is reused as a Sub-Graph or called by an agent. */
  inputs?: StoryboardInputParam[]
  /** A Logic Board's graph properties (`GraphDoc.properties`). */
  properties?: GraphProperty[]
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
  hint?: string
  ordered?: boolean
  addStepLabel?: string
}

export interface StoryNodeCatalogEntry {
  kind: StoryNodeKind
  category: StoryNodeCategory
  /** Human-readable top-level category for the Add Node menu (e.g. "Story & Stage"). */
  menuGroup: string
  /** Human-readable subcategory inside `menuGroup` (e.g. "Scenes & Prose"). */
  menuSubgroup: string
  label: string
  badge: string
  description: string
  tone: 'default' | 'ok' | 'alert' | 'accent' | 'cyan'
  /** Takes over the stage when it runs, so it owns art, a layout and enter/exit transitions. */
  stage?: boolean
  /** Which of its data fields point at other entries that must travel with the board on export (and be re-pointed on import). */
  exports?: ExportFields
  defaultData: () => StoryNodeData
}
