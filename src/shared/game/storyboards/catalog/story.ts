import type { StoryNodeCatalogEntry } from '../types'
import { ALL_CTX, CHAT_WORLD_CTX, STORY_CTX } from './contexts'

export const STORY_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'curtain',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
    label: 'Curtain',
    badge: 'CURTAIN',
    description: 'Fade to black, fade in, or atmospheric caption card.',
    tone: 'accent',
    defaultData: () => ({ curtainMode: 'fade_black', durationMs: 800, caption: '' })
  },
  {
    kind: 'title_card',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
    label: 'Title Card',
    badge: 'ACT',
    description: 'Full-screen illustrated Act/Chapter title + subtitle card.',
    tone: 'accent',
    defaultData: () => ({ subtitle: 'Act I', caption: '' })
  },
  {
    kind: 'narration',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
    label: 'Narration',
    badge: 'STORY',
    description: 'Illustrated multi-beat narration pages over a shared backdrop (supports {{var}}).',
    tone: 'accent',
    defaultData: () => ({ text: '', beats: [{ id: 'beat_1', text: '' }], moodPreset: 'none' })
  },
  {
    kind: 'scene_line',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
    label: 'Visual Novel Scene',
    badge: 'VN',
    description: 'Backdrop + standees + multi-line character dialogue script inside one node.',
    tone: 'accent',
    defaultData: () => ({ speakerName: '', standeeSide: 'left', text: '', lines: [{ id: 'l1', speakerName: '', standeeSide: 'left', text: '' }] })
  },
  {
    kind: 'story_scroll',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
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
    kind: 'player_input',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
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
    category: 'leaf',
    stage: true,
    contexts: CHAT_WORLD_CTX,
    label: 'Character Setup',
    badge: 'HERO',
    description: 'Pick a preset hero or describe your persona for the opening.',
    tone: 'accent',
    defaultData: () => ({
      allowPresets: true,
      allowAgentSynthesis: true,
      promptPlaceholder: 'Describe who you are, your calling, or the role you want to play…'
    })
  },
  {
    kind: 'card_draw',
    category: 'leaf',
    stage: true,
    contexts: STORY_CTX,
    label: 'Card / Repo Draw',
    badge: 'DRAW',
    description: 'Draw 1–5 live cards from any Seven Repo or Card Deck and reveal on stage.',
    tone: 'accent',
    defaultData: () => ({ deckKind: 'repo', sourceId: '', drawCount: 1, varName: 'drawn_card', caption: 'Fate deals a card…' })
  },
  {
    kind: 'card_swap',
    category: 'leaf',
    contexts: CHAT_WORLD_CTX,
    label: 'Card Swap (Give / Take)',
    badge: 'SWAP',
    description: 'Give or take cards from the active deck/hand and record the change in Chronicle.',
    tone: 'ok',
    defaultData: () => ({ cardSwap: { give: [], take: [] }, caption: '' })
  },
  {
    kind: 'set_var',
    category: 'leaf',
    contexts: ALL_CTX,
    label: 'Set Variables',
    badge: 'VAR',
    description: 'Set, toggle, clear, or add/subtract one or more variables/counters in a batch.',
    tone: 'ok',
    defaultData: () => ({ varName: 'score', varOp: 'set', varValue: '1', varOps: [{ varName: 'score', varOp: 'set', varValue: '1' }] })
  },
  {
    kind: 'audio_cue',
    category: 'leaf',
    contexts: STORY_CTX,
    label: 'Audio / Music Cue',
    badge: 'AUDIO',
    description: 'Start, switch, or stop background music / ambient audio.',
    tone: 'ok',
    defaultData: () => ({ audioAction: 'play', ambientTrack: '' })
  },
  {
    kind: 'atmosphere',
    category: 'leaf',
    contexts: STORY_CTX,
    label: 'Atmosphere',
    badge: 'MOOD',
    description: 'Shift weather VFX, MoodGlow lighting, or ambient audio.',
    tone: 'ok',
    defaultData: () => ({ weather: 'clear', moodPreset: 'none', moodStrength: 0.35 })
  },
  {
    kind: 'chronicle_note',
    category: 'leaf',
    contexts: ALL_CTX,
    label: 'Chronicle Note',
    badge: 'LOG',
    description: 'Silently record a formatted beat (with {{var}}) into the Chronicle.',
    tone: 'ok',
    defaultData: () => ({ text: '' })
  },
  {
    kind: 'chat_context',
    category: 'leaf',
    contexts: CHAT_WORLD_CTX,
    label: 'Chat Context',
    badge: 'CTX',
    description: 'Queue target Agent, Style, @entry refs, or director notes for the caller.',
    tone: 'ok',
    defaultData: () => ({ agentId: '', style: '', attachRefs: [], directorNote: '' })
  },
  {
    kind: 'chat_handoff',
    category: 'leaf',
    contexts: ALL_CTX,
    label: 'Launch Chat / View',
    badge: 'GO',
    description: 'Send the player into Default, Tabletop, or Cinema Chat — or directly into Play View — with atmosphere, Chronicle, and an optional opening prompt.',
    tone: 'ok',
    defaultData: () => ({ openingPrompt: '', includeChronicle: true, targetView: 'current', handoffSendMode: 'send' })
  },
]
