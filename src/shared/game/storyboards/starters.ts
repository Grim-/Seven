import type { Storyboard } from './types'

export function starterOpeningStoryboard(worldId: string, id = 'opening_awakening'): Storyboard {
  return {
    id,
    worldId,
    title: 'Opening: Awakening',
    description: 'Fade from black, wake into the world, choose or synthesize your character, and begin the opening scene.',
    trigger: { on: 'new_save', once: true },
    entryNodeId: 'curtain_start',
    nodes: [
      {
        id: 'curtain_start',
        kind: 'curtain',
        title: 'Fade From Black',
        x: 60,
        y: 140,
        data: { curtainMode: 'fade_black', durationMs: 900, caption: 'Sunlight breaks across your closed eyelids…' }
      },
      {
        id: 'narration_wake',
        kind: 'narration',
        title: 'First Light',
        x: 380,
        y: 140,
        data: {
          text: 'You wake slowly, eyes blurring against morning light. Distant voices murmur beyond the doorway, and the scent of woodsmoke lingers in the air.',
          moodPreset: 'hearth'
        }
      },
      {
        id: 'char_setup',
        kind: 'character_setup',
        title: 'Who Are You?',
        x: 700,
        y: 140,
        data: {
          allowPresets: true,
          allowAgentSynthesis: true,
          promptPlaceholder: 'Describe who you are, what you carry, or how you ended up here…'
        }
      },
      {
        id: 'opening_scroll',
        kind: 'story_scroll',
        title: 'First Steps',
        x: 1040,
        y: 140,
        data: {
          subtitle: 'Prologue',
          text: 'Before you step outside, a worn pack rests beside the cot and voices rise from the yard below.',
          allowDmImprov: true,
          choices: [
            { id: 'c_listen', label: 'Listen at the door', checkId: 'perception', dc: 12, outcomeText: 'You catch hurried whispers about a dispute at the square.' },
            { id: 'c_step_out', label: 'Step straight outside', outcomeText: 'You shoulder your pack and push open the door.' }
          ]
        }
      }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'curtain_start', fromPort: 'next', toNodeId: 'narration_wake' },
      { id: 'e2', fromNodeId: 'narration_wake', fromPort: 'next', toNodeId: 'char_setup' },
      { id: 'e3', fromNodeId: 'char_setup', fromPort: 'next', toNodeId: 'opening_scroll' }
    ],
    updatedAt: Date.now()
  }
}

export function starterChatStoryboard(id = 'chat_prelude'): Storyboard {
  return {
    id,
    worldId: '',
    title: 'Interactive Chat Prelude',
    description: 'Set the mood, define your persona, make branching opening choices, and hand the chronicle straight into a live Chat session.',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'curtain_start',
    nodes: [
      {
        id: 'curtain_start',
        kind: 'curtain',
        title: 'Opening Curtain',
        x: 60,
        y: 140,
        data: { curtainMode: 'fade_black', durationMs: 800, caption: 'Rain taps against the glass as the scene begins…' }
      },
      {
        id: 'char_setup',
        kind: 'character_setup',
        title: 'Who Are You?',
        x: 380,
        y: 140,
        data: {
          allowPresets: false,
          allowAgentSynthesis: true,
          promptPlaceholder: 'Describe your character, mood, or the role you want to play in this chat…'
        }
      },
      {
        id: 'opening_scroll',
        kind: 'story_scroll',
        title: 'Set the Scene',
        x: 720,
        y: 140,
        data: {
          subtitle: 'Opening Choice',
          text: 'Before the conversation begins, choose the tone and opening beat that drops you straight into the moment.',
          allowDmImprov: false,
          choices: [
            { id: 'c_direct', label: 'Walk straight in and speak first', outcomeText: 'You step across the threshold with purpose, wasting no words.' },
            { id: 'c_observe', label: 'Observe quietly from the edge', checkId: 'perception', dc: 11, outcomeText: 'You catch a subtle detail before anyone notices you.' }
          ]
        }
      },
      {
        id: 'handoff',
        kind: 'chat_handoff',
        title: 'Launch Chat Session',
        x: 1080,
        y: 140,
        data: {
          openingPrompt: 'Begin the scene immediately based on the Opening Chronicle above. Match the tone, honor every choice and roll outcome, and respond in-character.',
          includeChronicle: true,
          newSession: true
        }
      }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'curtain_start', fromPort: 'next', toNodeId: 'char_setup' },
      { id: 'e2', fromNodeId: 'char_setup', fromPort: 'next', toNodeId: 'opening_scroll' },
      { id: 'e3', fromNodeId: 'opening_scroll', fromPort: 'choice:c_direct', toNodeId: 'handoff' },
      { id: 'e4', fromNodeId: 'opening_scroll', fromPort: 'choice:c_observe:pass', toNodeId: 'handoff' },
      { id: 'e5', fromNodeId: 'opening_scroll', fromPort: 'choice:c_observe:fail', toNodeId: 'handoff' }
    ],
    updatedAt: Date.now()
  }
}

export function starterDecisionStoryboard(id = 'quick_decision', title = 'Quick Decision'): Storyboard {
  return {
    id,
    worldId: '',
    title,
    description: 'Compact inline branching decision with optional skill checks and tailored outcomes.',
    presentation: 'inline',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'decision_scroll',
    nodes: [
      {
        id: 'decision_scroll',
        kind: 'story_scroll',
        title,
        x: 120,
        y: 120,
        data: {
          subtitle: 'Decision',
          text: 'What do you do next?',
          allowDmImprov: false,
          choices: [
            { id: 'c1', label: 'Take the direct approach', outcomeText: 'You step forward decisively.' },
            { id: 'c2', label: 'Try a subtle gambit', checkId: 'persuasion', dc: 12, outcomeText: 'Your careful words land.' }
          ]
        }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export function starterActionStoryboard(id = 'skill_action', title = 'Action Check'): Storyboard {
  return {
    id,
    worldId: '',
    title,
    description: 'Inline skill check branching cleanly into Pass and Fail outcomes.',
    presentation: 'inline',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'check_1',
    nodes: [
      {
        id: 'check_1',
        kind: 'skill_check',
        title,
        x: 80,
        y: 140,
        data: { checkId: 'perception', dc: 12, critBranches: false, text: 'Test your nerve against the odds.' }
      },
      {
        id: 'pass_out',
        kind: 'chat_handoff',
        title: 'On Pass',
        x: 430,
        y: 70,
        data: { openingPrompt: 'The check succeeded — describe the rewarding breakthrough.', includeChronicle: true }
      },
      {
        id: 'fail_out',
        kind: 'chat_handoff',
        title: 'On Fail',
        x: 430,
        y: 230,
        data: { openingPrompt: 'The check failed — introduce a tense complication.', includeChronicle: true }
      }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'check_1', fromPort: 'pass', toNodeId: 'pass_out' },
      { id: 'e2', fromNodeId: 'check_1', fromPort: 'fail', toNodeId: 'fail_out' }
    ],
    updatedAt: Date.now()
  }
}

export function starterBlankStoryboard(worldId: string, id = 'blank_graph', title = 'New Storyboard'): Storyboard {
  return {
    id,
    worldId,
    title,
    description: '',
    presentation: 'stage',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'beat_1',
    nodes: [
      {
        id: 'beat_1',
        kind: 'narration',
        title: 'Opening Beat',
        x: 120,
        y: 140,
        data: { text: '', beats: [{ id: 'beat_1', text: '' }] }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export function starterTriggerGraph(id = 'trigger_graph', title = 'Trigger Graph'): Storyboard {
  return {
    id,
    worldId: '',
    title,
    description: 'Headless gameplay trigger logic graph.',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'eff_1',
    nodes: [
      {
        id: 'eff_1',
        kind: 'trigger_heal',
        title: 'Heal 25',
        x: 120,
        y: 120,
        data: { healAmount: '25' }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}
