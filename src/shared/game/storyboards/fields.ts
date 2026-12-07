import type { ExposableFieldSpec, StoryNode, StoryNodeKind } from './types'
import { resolveSceneLines, resolveVarOps } from './vars'

/**
 * Typed per-kind fields exposed on child nodes so parent `Sub-Graph` nodes show real defaults
 * and real Seven pickers immediately without mutating the reusable template sub-graph.
 */
export const EXPOSABLE_NODE_FIELDS: Partial<Record<StoryNodeKind, readonly ExposableFieldSpec[]>> = {
  // Decorators
  gate: [
    { key: 'flag', label: 'Flag / Variable', kind: 'flag' },
    { key: 'expected', label: 'Expected Value', kind: 'text' },
    { key: 'requireComponent', label: 'Required ECS Component', kind: 'component' }
  ],
  once: [{ key: 'onceKey', label: 'Once Key', kind: 'flag' }],
  repeater: [
    { key: 'repeatCount', label: 'Repeat Count', kind: 'number' },
    { key: 'whileFlag', label: 'While Flag Set', kind: 'flag' }
  ],
  chance: [{ key: 'percent', label: 'Success Chance %', kind: 'number' }],
  delay: [
    { key: 'durationMs', label: 'Hold Duration (ms)', kind: 'number' },
    { key: 'caption', label: 'Hold Caption', kind: 'text' }
  ],
  cooldown: [
    { key: 'cooldownKey', label: 'Cooldown Key', kind: 'flag' },
    { key: 'cooldownMinutes', label: 'Cooldown (Minutes)', kind: 'number' }
  ],
  mood_scope: [{ key: 'ambientTrack', label: 'Audio Track', kind: 'audio' }],
  // Conditions
  branch: [
    { key: 'flag', label: 'Flag / Variable', kind: 'flag' },
    { key: 'expected', label: 'Expected Value', kind: 'text' }
  ],
  skill_check: [
    { key: 'checkId', label: 'Skill / Check', kind: 'check' },
    { key: 'dc', label: 'Difficulty (DC)', kind: 'number' },
    { key: 'actorRef', label: 'Rolling Actor', kind: 'actor' },
    { key: 'creatureId', label: 'Opposing Creature', kind: 'monster' },
    { key: 'text', label: 'Prompt Caption', kind: 'textarea' },
    { key: 'passNote', label: 'Pass Outcome Note', kind: 'textarea' },
    { key: 'failNote', label: 'Fail Outcome Note', kind: 'textarea' },
    { key: 'image', label: 'Backdrop Art', kind: 'art' }
  ],
  has_component: [
    { key: 'requireComponent', label: 'ECS Component', kind: 'component' },
    { key: 'itemId', label: 'Catalog Item', kind: 'item' }
  ],
  stat_check: [
    { key: 'statKey', label: 'Stat / Resource', kind: 'stat' },
    { key: 'threshold', label: 'Threshold', kind: 'number' }
  ],
  location_check: [
    { key: 'placeKey', label: 'Place', kind: 'place' },
    { key: 'regionKey', label: 'Region', kind: 'region' },
    { key: 'mapId', label: 'Map', kind: 'map' }
  ],
  time_weather_check: [{ key: 'weather', label: 'Weather', kind: 'weather' }],
  faction_check: [
    { key: 'factionId', label: 'Faction', kind: 'faction' },
    { key: 'stance', label: 'Required Stance', kind: 'stance' },
    { key: 'minPower', label: 'Minimum Power', kind: 'number' }
  ],
  actor_status_check: [{ key: 'actorRef', label: 'Actor / Target', kind: 'actor' }],
  // Story Leafs
  curtain: [
    { key: 'caption', label: 'Caption', kind: 'text' },
    { key: 'durationMs', label: 'Duration (ms)', kind: 'number' },
    { key: 'image', label: 'Held Still Art', kind: 'art' }
  ],
  title_card: [
    { key: 'subtitle', label: 'Eyebrow / Act', kind: 'text' },
    { key: 'caption', label: 'Tagline', kind: 'text' },
    { key: 'image', label: 'Backdrop Art', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' },
    { key: 'overlayImage', label: 'Foreground Overlay', kind: 'art' }
  ],
  scene_line: [
    { key: 'speakerSheet', label: 'Speaker', kind: 'actor' },
    { key: 'speakerName', label: 'Speaker Display Name', kind: 'text' },
    { key: 'speakerImage', label: 'Speaker Portrait', kind: 'art' },
    { key: 'image', label: 'Scene Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' },
    { key: 'text', label: 'Opening Line', kind: 'textarea' }
  ],
  story_scroll: [
    { key: 'subtitle', label: 'Eyebrow Header', kind: 'text' },
    { key: 'text', label: 'Scene Prose', kind: 'textarea' },
    { key: 'image', label: 'Scene Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' }
  ],
  character_card: [
    { key: 'speakerSheet', label: 'Character / Actor', kind: 'actor' },
    { key: 'speakerName', label: 'Display Name Override', kind: 'text' },
    { key: 'epithet', label: 'Epithet / Role', kind: 'text' },
    { key: 'caption', label: 'Tagline / Bio', kind: 'textarea' },
    { key: 'speakerImage', label: 'Portrait Override', kind: 'art' },
    { key: 'image', label: 'Backdrop Art', kind: 'art' }
  ],
  comic_panel: [
    { key: 'image', label: 'Page Background', kind: 'art' },
    { key: 'caption', label: 'Page Header', kind: 'text' }
  ],
  location_banner: [
    { key: 'placeKey', label: 'World Place', kind: 'place' },
    { key: 'subtitle', label: 'Location Title', kind: 'text' },
    { key: 'stampMeta', label: 'Time / Region Stamp', kind: 'text' },
    { key: 'caption', label: 'Epigraph / Tagline', kind: 'text' },
    { key: 'image', label: 'Establishing Art', kind: 'art' }
  ],
  item_spotlight: [
    { key: 'itemId', label: 'Catalog Item', kind: 'item' },
    { key: 'subtitle', label: 'Eyebrow / Rarity', kind: 'text' },
    { key: 'caption', label: 'Flavor / Lore Note', kind: 'textarea' },
    { key: 'image', label: 'Custom Relic Art', kind: 'art' }
  ],
  player_input: [
    { key: 'varName', label: 'Save to Variable', kind: 'flag' },
    { key: 'text', label: 'Question Prompt', kind: 'textarea' }
  ],
  card_draw: [
    { key: 'sourceId', label: 'Repo / Card Deck', kind: 'repo_or_deck' },
    { key: 'drawCount', label: 'Draw Count', kind: 'number' },
    { key: 'varName', label: 'Store Variable', kind: 'flag' },
    { key: 'caption', label: 'Reveal Caption', kind: 'text' }
  ],
  set_var: [
    { key: 'varName', label: 'Variable Name', kind: 'flag' },
    { key: 'varValue', label: 'Value / Delta', kind: 'text' }
  ],
  audio_cue: [{ key: 'ambientTrack', label: 'Audio Track', kind: 'audio' }],
  atmosphere: [
    { key: 'weather', label: 'Weather', kind: 'weather' },
    { key: 'ambientTrack', label: 'Audio Track', kind: 'audio' }
  ],
  chronicle_note: [{ key: 'text', label: 'Chronicle Entry', kind: 'textarea' }],
  chat_context: [
    { key: 'agentId', label: 'Target Chat Agent', kind: 'agent' },
    { key: 'directorNote', label: 'Director Guidance', kind: 'textarea' }
  ],
  chat_handoff: [
    { key: 'openingPrompt', label: 'Return Directive', kind: 'textarea' },
    { key: 'agentId', label: 'Agent Hint', kind: 'agent' },
    { key: 'targetWorldId', label: 'Target World', kind: 'world' }
  ],
  // World & Trigger Leafs
  move_actor: [
    { key: 'actorRef', label: 'Actor / Target', kind: 'actor_multi' },
    { key: 'placeKey', label: 'Destination Place', kind: 'place' }
  ],
  dialogue: [
    { key: 'speakerRef', label: 'Speaker', kind: 'actor' },
    { key: 'openingLine', label: 'Opening Line', kind: 'textarea' }
  ],
  meta_event: [{ key: 'eventId', label: 'World Event', kind: 'event' }],
  travel_map: [
    { key: 'targetWorldId', label: 'Target World', kind: 'world' },
    { key: 'placeKey', label: 'Target Place', kind: 'place' },
    { key: 'mapId', label: 'Target Map', kind: 'map' },
    { key: 'travelMinutes', label: 'Travel Time (Minutes)', kind: 'number' }
  ],
  advance_clock: [{ key: 'clockAdvanceMinutes', label: 'Minutes', kind: 'number' }],
  grant_reward: [
    { key: 'itemId', label: 'Catalog Item', kind: 'item' },
    { key: 'quantity', label: 'Quantity', kind: 'number' },
    { key: 'gold', label: 'Gold', kind: 'number' },
    { key: 'xp', label: 'XP', kind: 'number' },
    { key: 'reason', label: 'Reward Note', kind: 'text' }
  ],
  faction_shift: [
    { key: 'factionId', label: 'Faction', kind: 'faction' },
    { key: 'stance', label: 'Set Stance', kind: 'stance' },
    { key: 'powerDelta', label: 'Power Change', kind: 'number' },
    { key: 'boardMessage', label: 'Board Notice', kind: 'text' }
  ],
  unlock_knowledge: [
    { key: 'knowledgeKey', label: 'Knowledge Key', kind: 'flag' },
    { key: 'text', label: 'Codex Toast', kind: 'textarea' }
  ],
  spawn_entity: [
    { key: 'monsterId', label: 'Creature / NPC', kind: 'monster' },
    { key: 'placeKey', label: 'Spawn Place', kind: 'place' },
    { key: 'count', label: 'Count', kind: 'number' }
  ],
  open_shop: [
    { key: 'shopTableId', label: 'Stock Loot Table', kind: 'loot_table' },
    { key: 'buyRate', label: 'Buy Price Multiplier', kind: 'number' },
    { key: 'sellRate', label: 'Sell Price Multiplier', kind: 'number' },
    { key: 'text', label: 'Shopkeeper Intro', kind: 'textarea' }
  ],
  trigger_damage: [
    { key: 'damageAmount', label: 'Damage / Dice', kind: 'text' },
    { key: 'damageType', label: 'Damage Type', kind: 'damage_type' },
    { key: 'actorRef', label: 'Target', kind: 'actor_multi' }
  ],
  trigger_heal: [
    { key: 'healAmount', label: 'Heal Amount / Dice', kind: 'text' },
    { key: 'actorRef', label: 'Target', kind: 'actor_multi' }
  ],
  trigger_buff: [
    { key: 'buffId', label: 'Catalog Buff', kind: 'buff' },
    { key: 'actorRef', label: 'Target', kind: 'actor_multi' }
  ],
  trigger_loot: [{ key: 'lootTableId', label: 'Loot Table', kind: 'loot_table' }],
  trigger_combat: [{ key: 'monsterId', label: 'Enemy / Creature', kind: 'monster' }]
}

export function exposableFieldsForNode(node: StoryNode): ExposableFieldSpec[] {
  return [{ key: 'title', label: 'Node Title', kind: 'text' }, ...(EXPOSABLE_NODE_FIELDS[node.kind] ?? [])]
}

export function readNodeFieldValue(node: StoryNode, key: string): string | number | boolean {
  if (key === 'title') return node.title
  if (
    node.kind === 'scene_line' &&
    (key === 'speakerSheet' || key === 'speakerName' || key === 'speakerImage' || key === 'text')
  ) {
    const first = resolveSceneLines(node.data)[0]
    if (first) {
      const val = first[key]
      if (typeof val === 'string') return val
    }
  }
  if (node.kind === 'set_var' && (key === 'varName' || key === 'varValue')) {
    const first = resolveVarOps(node.data)[0]
    if (first) return first[key]
  }
  const raw = (node.data as Record<string, unknown>)[key]
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw
  return ''
}
