import type { ExposableFieldSpec, StoryNode, StoryNodeKind } from './types'

/**
 * Typed per-kind fields that can be pinned/exposed on a child node OR overridden directly
 * from a parent `Sub-Graph` node (`nodeOverrides`) without mutating the template sub-graph.
 */
export const EXPOSABLE_NODE_FIELDS: Partial<Record<StoryNodeKind, readonly ExposableFieldSpec[]>> = {
  // Decorators
  gate: [
    { key: 'flag', label: 'Flag / Var', kind: 'text' },
    { key: 'expected', label: 'Expected Value', kind: 'text' },
    { key: 'requireComponent', label: 'Required Component', kind: 'text' }
  ],
  once: [{ key: 'onceKey', label: 'Once Key', kind: 'text' }],
  repeater: [
    { key: 'repeatCount', label: 'Repeat Count', kind: 'number' },
    { key: 'whileFlag', label: 'While Flag', kind: 'text' }
  ],
  chance: [{ key: 'percent', label: 'Chance %', kind: 'number' }],
  delay: [
    { key: 'durationMs', label: 'Duration (ms)', kind: 'number' },
    { key: 'caption', label: 'Hold Caption', kind: 'text' }
  ],
  cooldown: [
    { key: 'cooldownKey', label: 'Cooldown Key', kind: 'text' },
    { key: 'cooldownMinutes', label: 'Minutes', kind: 'number' }
  ],
  mood_scope: [{ key: 'ambientTrack', label: 'Ambient Track', kind: 'text' }],
  // Conditions
  branch: [
    { key: 'flag', label: 'Flag / Var', kind: 'text' },
    { key: 'expected', label: 'Expected Value', kind: 'text' }
  ],
  skill_check: [
    { key: 'checkId', label: 'Skill / Check ID', kind: 'text' },
    { key: 'dc', label: 'Difficulty (DC)', kind: 'number' },
    { key: 'text', label: 'Prompt Caption', kind: 'textarea' },
    { key: 'image', label: 'Backdrop', kind: 'art' }
  ],
  has_component: [
    { key: 'requireComponent', label: 'ECS Component', kind: 'text' },
    { key: 'itemId', label: 'Item ID', kind: 'text' }
  ],
  stat_check: [
    { key: 'statKey', label: 'Stat / Resource', kind: 'text' },
    { key: 'threshold', label: 'Threshold', kind: 'number' }
  ],
  location_check: [
    { key: 'placeKey', label: 'Place Key', kind: 'text' },
    { key: 'regionKey', label: 'Region Key', kind: 'text' },
    { key: 'mapId', label: 'Map ID', kind: 'text' }
  ],
  time_weather_check: [{ key: 'weather', label: 'Weather', kind: 'text' }],
  faction_check: [
    { key: 'factionId', label: 'Faction ID', kind: 'text' },
    { key: 'stance', label: 'Stance', kind: 'text' },
    { key: 'minPower', label: 'Min Power', kind: 'number' }
  ],
  actor_status_check: [{ key: 'actorRef', label: 'Actor / NPC Ref', kind: 'text' }],
  // Story Leafs
  curtain: [
    { key: 'caption', label: 'Caption', kind: 'text' },
    { key: 'durationMs', label: 'Duration (ms)', kind: 'number' },
    { key: 'image', label: 'Held Still', kind: 'art' }
  ],
  title_card: [
    { key: 'subtitle', label: 'Subtitle', kind: 'text' },
    { key: 'image', label: 'Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' },
    { key: 'overlayImage', label: 'Foreground Overlay', kind: 'art' }
  ],
  narration: [
    { key: 'text', label: 'Prose / Beat 1', kind: 'textarea' },
    { key: 'image', label: 'Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' }
  ],
  scene_line: [
    { key: 'speakerName', label: 'Speaker Name', kind: 'text' },
    { key: 'speakerSheet', label: 'Character Sheet', kind: 'sheet' },
    { key: 'speakerImage', label: 'Standee Portrait', kind: 'art' },
    { key: 'image', label: 'Scene Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' },
    { key: 'text', label: 'Opening Line', kind: 'textarea' },
  ],
  story_scroll: [
    { key: 'subtitle', label: 'Eyebrow Subtitle', kind: 'text' },
    { key: 'text', label: 'Scroll Prose', kind: 'textarea' },
    { key: 'image', label: 'Illustration', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' }
  ],
  player_input: [
    { key: 'varName', label: 'Target Variable', kind: 'text' },
    { key: 'text', label: 'Question Prompt', kind: 'textarea' }
  ],
  card_draw: [
    { key: 'sourceId', label: 'Repo / Deck ID', kind: 'text' },
    { key: 'drawCount', label: 'Draw Count', kind: 'number' },
    { key: 'varName', label: 'Store Variable', kind: 'text' },
    { key: 'caption', label: 'Caption', kind: 'text' }
  ],
  set_var: [
    { key: 'varName', label: 'Variable Name', kind: 'text' },
    { key: 'varValue', label: 'Value / Delta', kind: 'text' }
  ],
  audio_cue: [{ key: 'ambientTrack', label: 'Track ID', kind: 'text' }],
  atmosphere: [
    { key: 'weather', label: 'Weather', kind: 'text' },
    { key: 'ambientTrack', label: 'Ambient Track', kind: 'text' }
  ],
  chronicle_note: [{ key: 'text', label: 'Note Text', kind: 'textarea' }],
  chat_context: [
    { key: 'agentId', label: 'Agent ID', kind: 'text' },
    { key: 'directorNote', label: 'Director Note', kind: 'textarea' }
  ],
  chat_handoff: [
    { key: 'openingPrompt', label: 'Closing Directive', kind: 'textarea' },
    { key: 'agentId', label: 'Agent Hint', kind: 'text' }
  ],
  // World & Trigger Leafs
  move_actor: [
    { key: 'actorRef', label: 'Actor Ref', kind: 'text' },
    { key: 'placeKey', label: 'Place Key', kind: 'text' }
  ],
  dialogue: [
    { key: 'speakerRef', label: 'Speaker Ref', kind: 'text' },
    { key: 'openingLine', label: 'Opening Line', kind: 'textarea' }
  ],
  meta_event: [{ key: 'eventId', label: 'Event ID', kind: 'text' }],
  travel_map: [
    { key: 'placeKey', label: 'Place Key', kind: 'text' },
    { key: 'mapId', label: 'Map ID', kind: 'text' },
    { key: 'travelMinutes', label: 'Travel Minutes', kind: 'number' }
  ],
  advance_clock: [{ key: 'clockAdvanceMinutes', label: 'Minutes', kind: 'number' }],
  grant_reward: [
    { key: 'itemId', label: 'Item ID', kind: 'text' },
    { key: 'quantity', label: 'Quantity', kind: 'number' },
    { key: 'gold', label: 'Gold', kind: 'number' },
    { key: 'xp', label: 'XP', kind: 'number' },
    { key: 'reason', label: 'Reason', kind: 'text' }
  ],
  faction_shift: [
    { key: 'factionId', label: 'Faction ID', kind: 'text' },
    { key: 'stance', label: 'Stance', kind: 'text' },
    { key: 'powerDelta', label: 'Power Delta', kind: 'number' },
    { key: 'boardMessage', label: 'Board Message', kind: 'text' }
  ],
  unlock_knowledge: [
    { key: 'knowledgeKey', label: 'Knowledge Key', kind: 'text' },
    { key: 'text', label: 'Discovery Note', kind: 'textarea' }
  ],
  spawn_entity: [
    { key: 'monsterId', label: 'Blueprint / NPC ID', kind: 'text' },
    { key: 'placeKey', label: 'Place Key', kind: 'text' },
    { key: 'count', label: 'Count', kind: 'number' }
  ],
  trigger_damage: [
    { key: 'damageAmount', label: 'Damage / Dice', kind: 'text' },
    { key: 'damageType', label: 'Damage Type', kind: 'text' }
  ],
  trigger_heal: [{ key: 'healAmount', label: 'Heal / Dice', kind: 'text' }],
  trigger_buff: [{ key: 'buffId', label: 'Buff ID', kind: 'text' }],
  trigger_loot: [{ key: 'lootTableId', label: 'Loot Table ID', kind: 'text' }],
  trigger_combat: [{ key: 'monsterId', label: 'Creature ID', kind: 'text' }]
}

export function exposableFieldsForNode(node: StoryNode): ExposableFieldSpec[] {
  return [{ key: 'title', label: 'Node Title', kind: 'text' }, ...(EXPOSABLE_NODE_FIELDS[node.kind] ?? [])]
}

export function readNodeFieldValue(node: StoryNode, key: string): string | number | boolean {
  if (key === 'title') return node.title
  const raw = (node.data as Record<string, unknown>)[key]
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw
  return ''
}
