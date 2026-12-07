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
        kind: 'scene_line',
        title: 'First Light',
        x: 380,
        y: 140,
        data: {
          text: 'You wake slowly, eyes blurring against morning light. Distant voices murmur beyond the doorway, and the scent of woodsmoke lingers in the air.',
          lines: [
            {
              id: 'l_1',
              text: 'You wake slowly, eyes blurring against morning light. Distant voices murmur beyond the doorway, and the scent of woodsmoke lingers in the air.'
            }
          ],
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
        kind: 'scene_line',
        title: 'Opening Scene',
        x: 120,
        y: 140,
        data: { text: '', lines: [{ id: 'l_1', text: '' }] }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export function starterTriggerGraph(id = 'trigger_graph', title = 'Trigger Storyboard'): Storyboard {
  return {
    id,
    worldId: '',
    title,
    description: 'Background gameplay logic storyboard.',
    presentation: 'background',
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

export function starterPortalStoryboard(worldId: string, id = 'portal', title = 'Portal / Doorway'): Storyboard {
  return {
    id,
    worldId,
    title,
    description: 'Travel the party to another map, place, or world.',
    presentation: 'background',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'portal_1',
    nodes: [
      {
        id: 'portal_1',
        kind: 'travel_map',
        title,
        x: 120,
        y: 140,
        data: { targetWorldId: '', mapId: '', placeKey: '', travelMinutes: 0 }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export function starterTrapStoryboard(worldId: string, id = 'trap', title = 'Trap / Hazard'): Storyboard {
  return {
    id,
    worldId,
    title,
    description: 'Springs a hazard that deals damage (chain a skill check or flag gate ahead of it).',
    presentation: 'background',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'trap_dmg',
    nodes: [
      {
        id: 'trap_dmg',
        kind: 'trigger_damage',
        title: 'Spring Trap',
        x: 120,
        y: 140,
        data: { damageAmount: '10', damageType: 'piercing' }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export function starterShopStoryboard(worldId: string, id = 'shop', title = 'Merchant Shop'): Storyboard {
  return {
    id,
    worldId,
    title,
    description: 'Opens a shop stocked from catalog items or a loot table.',
    presentation: 'background',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'shop_1',
    nodes: [
      {
        id: 'shop_1',
        kind: 'open_shop',
        title,
        x: 120,
        y: 140,
        data: { shopStock: [], shopTableId: '', buyRate: 1, sellRate: 0.5, text: 'Browse the wares.' }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export function starterOutcomeStoryboard(worldId: string, id = 'event_outcome', title = 'Event Fallout'): Storyboard {
  return {
    id,
    worldId,
    title,
    description: 'World mutations, faction shifts, and chronicle notes fired when an event outcome takes effect.',
    presentation: 'background',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'note_1',
    nodes: [
      {
        id: 'note_1',
        kind: 'chronicle_note',
        title: 'Outcome Triggered',
        x: 120,
        y: 140,
        data: { text: `${title} took effect.` }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

/**
 * Full end-to-end live test board:
 * 1. Spools up the agent's model (Model Spool-Up Gate)
 * 2. Collects the player's character pitch (`{{char_concept}}`)
 * 3. Sends a live turn to the agent instructing it to call `sheet_write` to create the character sheet (`{{created_sheet}}` + `{{agent_reply}}`)
 * 4. Shows the freshly created Character Sheet live right inside the board (`character_card` using `{{created_sheet}}`)
 * 5. Branches to either continue the SAME live Chat session OR launch Play View New Adventure Setup pre-loaded with that character!
 */
export function starterAgentCharForgeStoryboard(
  worldId = '',
  id = 'agent_char_forge',
  title = 'Agent Character Forge'
): Storyboard {
  return {
    id,
    worldId,
    title,
    description:
      'End-to-end live test: spools up the model, asks the player for a character concept, has the agent create a real character sheet via sheet_write, displays the created sheet inside the board, and branches to Chat or Play View setup.',
    boardKind: 'story',
    presentation: 'stage',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'model_gate',
    nodes: [
      {
        id: 'model_gate',
        kind: 'ensure_model',
        title: 'Spool Up Model',
        x: 60,
        y: 180,
        data: {
          autoLoadModel: true,
          skipIfReady: true,
          autoContinue: true,
          caption: 'Warming up the agent model so it can forge your character live…'
        }
      },
      {
        id: 'pitch_input',
        kind: 'player_input',
        title: 'Pitch Your Character',
        x: 380,
        y: 180,
        data: {
          varName: 'char_concept',
          text: 'Describe the character you want the agent to forge for you — name (or let the agent name them), vibe, backstory, flaws, or role.',
          promptPlaceholder: 'e.g. A sarcastic clockwork apothecary hiding a forbidden relic…'
        }
      },
      {
        id: 'agent_forge',
        kind: 'agent_turn',
        title: 'Agent Forges Character Sheet',
        x: 720,
        y: 180,
        data: {
          prompt:
            'The player pitched this character concept: "{{char_concept}}".\n\n1. Immediately call your `sheet_write` tool to create a brand-new character sheet with a memorable Name and rich fields (Appearance, Personality, Backstory, Skills/Abilities, Goals).\n2. After creating the sheet, introduce this character in 2–3 vivid sentences and include the `@sheet:<id>` link.',
          outputVar: 'agent_reply',
          outputSheetVar: 'created_sheet',
          autoLoadModel: true,
          autoContinue: false,
          allowFollowUp: true,
          recordToChronicle: true,
          caption: 'The agent is forging your character sheet live using sheet_write…'
        }
      },
      {
        id: 'show_sheet',
        kind: 'character_card',
        title: 'Meet Your Character',
        x: 1080,
        y: 180,
        data: {
          speakerSheet: '{{created_sheet}}',
          splashStyle: 'hades',
          epithet: 'Forged Live by Agent',
          caption: '{{agent_reply}}',
          traitChips: ['Live Sheet', 'Ready to Play']
        }
      },
      {
        id: 'next_step',
        kind: 'story_scroll',
        title: 'Where To Next?',
        x: 1420,
        y: 180,
        data: {
          subtitle: 'Character Ready',
          text: 'Your character sheet has been created in Seven and displayed directly inside the board. Choose how you want to continue:',
          allowDmImprov: false,
          choices: [
            { id: 'c_chat', label: 'Continue in Chat with this Agent', outcomeText: 'Carrying straight into the live chat session.' },
            { id: 'c_play', label: 'Start New Play View Adventure with this Character', outcomeText: 'Handing off to Play View New Adventure setup.' }
          ]
        }
      },
      {
        id: 'handoff_chat',
        kind: 'chat_handoff',
        title: 'Continue in Chat',
        x: 1780,
        y: 80,
        data: {
          targetView: 'chat_default',
          handoffSendMode: 'open_only',
          newSession: false,
          includeChronicle: true,
          openingPrompt: ''
        }
      },
      {
        id: 'handoff_play',
        kind: 'chat_handoff',
        title: 'Launch Play Setup',
        x: 1780,
        y: 280,
        data: {
          targetView: 'play_view',
          playHandoffMode: 'new_adventure',
          playerSheetRef: '{{created_sheet}}',
          handoffSendMode: 'open_only',
          includeChronicle: true,
          openingPrompt: '{{agent_reply}}'
        }
      }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'model_gate', fromPort: 'next', toNodeId: 'pitch_input' },
      { id: 'e2', fromNodeId: 'pitch_input', fromPort: 'next', toNodeId: 'agent_forge' },
      { id: 'e3', fromNodeId: 'agent_forge', fromPort: 'next', toNodeId: 'show_sheet' },
      { id: 'e4', fromNodeId: 'show_sheet', fromPort: 'next', toNodeId: 'next_step' },
      { id: 'e5', fromNodeId: 'next_step', fromPort: 'choice:c_chat', toNodeId: 'handoff_chat' },
      { id: 'e6', fromNodeId: 'next_step', fromPort: 'choice:c_play', toNodeId: 'handoff_play' }
    ],
    updatedAt: Date.now()
  }
}
