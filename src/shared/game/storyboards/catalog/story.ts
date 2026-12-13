import { ITEM_TEMPLATES } from '../../templateKinds'
import {
  BACKDROP_EXPORTS,
  CAST_EXPORTS,
  CHOICES_EXPORTS,
  LINES_EXPORTS,
  LINKS_EXPORTS,
  SELECT_OPTIONS_EXPORTS,
  SHEET_EXPORTS,
  SHEETS_EXPORTS,
  STAGE_EXPORTS
} from '../exports'
import type { StoryNodeCatalogEntry } from '../types'

export const STORY_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'curtain',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Scenes & Prose',
    stage: true,
    label: 'Curtain',
    badge: 'CURTAIN',
    description: 'Fade to black, fade in, or atmospheric caption card.',
    tone: 'accent',
    defaultData: () => ({ curtainMode: 'fade_black', durationMs: 800, caption: '' })
  },
  {
    kind: 'title_card',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Scenes & Prose',
    stage: true,
    label: 'Title Card',
    badge: 'ACT',
    description: 'Full-screen illustrated Act/Chapter title + subtitle card.',
    tone: 'accent',
    defaultData: () => ({ subtitle: 'Act I', caption: '' })
  },
  {
    kind: 'scene_line',
    exports: { ...STAGE_EXPORTS, speakerSheet: SHEET_EXPORTS, cast: CAST_EXPORTS, lines: LINES_EXPORTS },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Scenes & Prose',
    stage: true,
    label: 'Visual Novel Scene',
    badge: 'VN',
    description: 'Backdrop + standees + multi-line character dialogue script inside one node.',
    tone: 'accent',
    defaultData: () => ({ speakerName: '', standeeSide: 'left', text: '', lines: [{ id: 'l1', speakerName: '', standeeSide: 'left', text: '' }] })
  },
  {
    kind: 'story_scroll',
    exports: { ...STAGE_EXPORTS, choices: CHOICES_EXPORTS },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Scenes & Prose',
    stage: true,
    label: 'Story Scroll',
    badge: 'SCROLL',
    description: 'Illustrated multi-choice book page with per-choice skill checks & gates.',
    tone: 'accent',
    defaultData: () => ({
      subtitle: 'Scene',
      text: '',
      allowDmImprov: true,
      choices: [{ id: 'c1', label: 'Continue' }]
    })
  },
  {
    kind: 'character_card',
    exports: { ...STAGE_EXPORTS, speakerSheet: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Comic & Visuals',
    stage: true,
    label: 'Character Splash Card',
    badge: 'SPLASH',
    description: 'Full-bleed Hades / Borderlands / Manga character introduction card pulled live from a Character Sheet, NPC, or Player.',
    tone: 'accent',
    defaultData: () => ({
      splashStyle: 'hades',
      epithet: '',
      caption: '',
      traitChips: []
    })
  },
  {
    kind: 'comic_panel',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Comic & Visuals',
    stage: true,
    label: 'Comic / Manga Page',
    badge: 'COMIC',
    description: 'Multi-panel illustrated comic/manga page with speech/shout/thought bubbles, SFX stamps, and panel-by-panel reveal.',
    tone: 'accent',
    defaultData: () => ({
      comicLayout: 'strip_3',
      revealMode: 'sequential',
      comicPanels: [
        { id: 'p1', bubbleStyle: 'narration', text: '' },
        { id: 'p2', bubbleStyle: 'speech', text: '' },
        { id: 'p3', bubbleStyle: 'shout', text: '', sfxStamp: 'SLASH!' }
      ]
    })
  },
  {
    kind: 'location_banner',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Comic & Visuals',
    stage: true,
    label: 'Location / Chapter Stamp',
    badge: 'LOC',
    description: 'Cinematic Souls / Persona / Storybook establishing-shot location or chapter title stamp.',
    tone: 'accent',
    defaultData: () => ({
      bannerStyle: 'souls',
      subtitle: '',
      stampMeta: '',
      caption: ''
    })
  },
  {
    kind: 'item_spotlight',
    exports: { ...STAGE_EXPORTS, itemId: ITEM_TEMPLATES },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Comic & Visuals',
    stage: true,
    label: 'Item / Relic Reveal',
    badge: 'RELIC',
    description: 'Illustrated Zelda / BG3-style artifact discovery showcase pulled live from a Catalog Item (with optional grant).',
    tone: 'accent',
    defaultData: () => ({
      subtitle: 'Relic Acquired',
      caption: '',
      grantItemOnView: false
    })
  },
  {
    kind: 'player_input',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Player & Cards',
    stage: true,
    label: 'Question / Input',
    badge: 'ASK',
    description: 'Prompt the player (text, choice pills, or slider) and store into {{var}}.',
    tone: 'accent',
    defaultData: () => ({
      varName: 'answer',
      text: 'Choose your path:',
      inputMode: 'choices',
      choiceOptions: ['Option A', 'Option B'],
      min: 1,
      max: 10
    })
  },
  {
    kind: 'character_setup',
    exports: { ...STAGE_EXPORTS, presetSheets: SHEETS_EXPORTS, pinnedSheets: SHEETS_EXPORTS, excludeSheets: SHEETS_EXPORTS },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Player & Cards',
    stage: true,
    label: 'Character Picker',
    badge: 'PICK',
    description: 'Pick a Character Sheet (assign as Player, Party Member, or any {{var}} like rival/starter) or forge a custom persona.',
    tone: 'accent',
    defaultData: () => ({
      allowPresets: true,
      allowAgentSynthesis: true,
      allowSheetWalkthrough: false,
      assignTarget: 'player',
      promptPlaceholder: 'Describe who you are, your calling, or the role you want to play…'
    })
  },
  {
    kind: 'character_creator',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Player & Cards',
    stage: true,
    label: 'Character Sheet Walkthrough',
    badge: 'FORGE',
    description: 'Guided step-by-step Character Sheet creation walkthrough (Identity & Portrait, Calling, Stats, Gear) that saves a real sheet.',
    tone: 'accent',
    defaultData: () => ({
      assignTarget: 'player',
      creatorSteps: ['identity', 'calling', 'stats', 'gear']
    })
  },
  {
    kind: 'card_draw',
    exports: { ...STAGE_EXPORTS, sourceId: { kindFrom: 'deckKind' } },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Player & Cards',
    stage: true,
    label: 'Card / Repo Draw',
    badge: 'DRAW',
    description: 'Draw 1–5 live cards from any Seven Repo or Card Deck and reveal on stage.',
    tone: 'accent',
    defaultData: () => ({ deckKind: 'repo', sourceId: '', drawCount: 1, varName: 'drawn_card', caption: 'Fate deals a card…' })
  },
  {
    kind: 'card_swap',
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Player & Cards',
    label: 'Card Swap (Give / Take)',
    badge: 'SWAP',
    description: 'Give or take cards from the active deck/hand and record the change in Chronicle.',
    tone: 'ok',
    defaultData: () => ({ cardSwap: { give: [], take: [] }, caption: '' })
  },
  {
    kind: 'set_var',
    category: 'leaf',
    menuGroup: 'Data & Chat',
    menuSubgroup: 'Variables & Chronicle',
    label: 'Set Variables',
    badge: 'VAR',
    description: 'Set, toggle, clear, or add/subtract one or more variables/counters in a batch.',
    tone: 'ok',
    defaultData: () => ({ varName: 'score', varOp: 'set', varValue: '1', varOps: [{ varName: 'score', varOp: 'set', varValue: '1' }] })
  },
  {
    kind: 'audio_cue',
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Stage & Audio',
    label: 'Audio / Music Cue',
    badge: 'AUDIO',
    description: 'Start, switch, or stop background music / ambient audio.',
    tone: 'ok',
    defaultData: () => ({ audioAction: 'play', ambientTrack: '' })
  },
  {
    kind: 'atmosphere',
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Stage & Audio',
    label: 'Atmosphere',
    badge: 'MOOD',
    description: 'Shift weather VFX, MoodGlow lighting, or ambient audio.',
    tone: 'ok',
    defaultData: () => ({ weather: 'clear', moodPreset: 'none', moodStrength: 0.35 })
  },
  {
    kind: 'chronicle_note',
    category: 'leaf',
    menuGroup: 'Data & Chat',
    menuSubgroup: 'Variables & Chronicle',
    label: 'Chronicle Note',
    badge: 'LOG',
    description: 'Silently record a formatted beat (with {{var}}) into the Chronicle.',
    tone: 'ok',
    defaultData: () => ({ text: '' })
  },
  {
    kind: 'ensure_model',
    exports: STAGE_EXPORTS,
    category: 'leaf',
    menuGroup: 'Data & Chat',
    menuSubgroup: 'Agent & Model',
    stage: true,
    label: 'Model Spool-Up Gate',
    badge: 'MODEL',
    description: 'Checks that the target agent/local model is loaded and ready — shows a live model loader gate and waits until ready before advancing.',
    tone: 'cyan',
    defaultData: () => ({
      agentId: '',
      autoLoadModel: true,
      skipIfReady: true,
      autoContinue: true,
      caption: 'Preparing the AI model before the scene begins…'
    })
  },
  {
    kind: 'agent_turn',
    exports: { ...STAGE_EXPORTS, agentId: 'agent' },
    category: 'leaf',
    menuGroup: 'Data & Chat',
    menuSubgroup: 'Agent & Model',
    stage: true,
    label: 'Live Agent Turn',
    badge: 'AGENT',
    description: 'Sends a prompt (with {{var}} and @refs) to the agent in a live session, streams their reply and tool calls (e.g. sheet_write), captures outputs into variables, and continues the graph.',
    tone: 'cyan',
    defaultData: () => ({
      agentId: '',
      prompt: 'Respond to the player based on {{char_concept}}.',
      outputVar: 'agent_reply',
      outputSheetVar: 'created_sheet',
      autoLoadModel: true,
      autoContinue: false,
      allowFollowUp: true,
      recordToChronicle: true
    })
  },
  {
    kind: 'chat_context',
    exports: { agentId: 'agent', attachRefs: LINKS_EXPORTS },
    category: 'leaf',
    menuGroup: 'Data & Chat',
    menuSubgroup: 'Chat Handoff',
    label: 'Chat Context',
    badge: 'CTX',
    description: 'Queue target Agent, Style, @entry refs, or director notes for the caller.',
    tone: 'ok',
    defaultData: () => ({ agentId: '', style: '', attachRefs: [], directorNote: '' })
  },
  {
    kind: 'chat_handoff',
    exports: { agentId: 'agent', playerSheetRef: SHEET_EXPORTS, agentSheetRef: SHEET_EXPORTS, chatBackdrop: BACKDROP_EXPORTS },
    category: 'leaf',
    menuGroup: 'Data & Chat',
    menuSubgroup: 'Chat Handoff',
    label: 'Launch Chat',
    badge: 'GO',
    description: 'Start or continue a chat (Default, Tabletop, Cinema) or jump into Play View — picks the agent and characters, overrides the agent prompt (append / prepend / replace) with the Return Directive, and sends an optional first message.',
    tone: 'ok',
    defaultData: () => ({
      openingPrompt: '',
      includeChronicle: true,
      targetView: 'current',
      handoffSendMode: 'send',
      newSession: true,
      promptMode: 'append'
    })
  },
  {
    kind: 'option_select',
    exports: { ...STAGE_EXPORTS, selectOptions: SELECT_OPTIONS_EXPORTS },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Player & Cards',
    stage: true,
    label: 'Pick Gallery',
    badge: 'PICK',
    description:
      'Show the player a gallery of illustrated cards to pick one from — hand-made options (image + any @link or text) and/or a list generated from any Kind filtered by tags, like Hero Select — and store the pick in a variable.',
    tone: 'accent',
    defaultData: () => ({
      pickerHeading: 'Choose one',
      choiceVar: 'selected',
      selectOptions: [
        { id: 'opt_1', label: 'Option 1' },
        { id: 'opt_2', label: 'Option 2' }
      ]
    })
  },
]
