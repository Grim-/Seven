import type { StoryNodeCatalogEntry } from '../types'
import { WORLD_META_CTX, WORLD_ONLY_CTX } from './contexts'

export const WORLD_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'move_actor',
    category: 'leaf',
    contexts: WORLD_ONLY_CTX,
    label: 'Move Actor',
    badge: 'MOVE',
    description: 'Move an NPC or party member to a Place or coordinate.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '', placeKey: '' })
  },
  {
    kind: 'dialogue',
    category: 'leaf',
    contexts: WORLD_ONLY_CTX,
    label: 'Dialogue',
    badge: 'TALK',
    description: 'Slide into Play View Hades dialogue with a speaker.',
    tone: 'ok',
    defaultData: () => ({ speakerRef: '', openingLine: '' })
  },
  {
    kind: 'meta_event',
    category: 'leaf',
    contexts: WORLD_ONLY_CTX,
    label: 'Meta-Event',
    badge: 'EVENT',
    description: 'Launch a Faction / World Meta-Event confrontation.',
    tone: 'alert',
    defaultData: () => ({ eventId: '', autoBegin: true })
  },
  {
    kind: 'world_mutation',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'World Mutation',
    badge: 'MUTATE',
    description: 'Atomically mutate flags, places, NPCs, map layers, or factions.',
    tone: 'ok',
    defaultData: () => ({ mutations: [] })
  },
  {
    kind: 'travel_map',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Travel / Portal',
    badge: 'PORTAL',
    description: 'Transition the party to another Map or enterable Place.',
    tone: 'ok',
    defaultData: () => ({ placeKey: '', mapId: '', travelMinutes: 0 })
  },
  {
    kind: 'advance_clock',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Advance Clock / Rest',
    badge: 'CLOCK',
    description: 'Fast-forward World Almanac time or trigger Short / Long Rest.',
    tone: 'ok',
    defaultData: () => ({ clockAdvanceMinutes: 60, restKind: 'none' })
  },
  {
    kind: 'grant_reward',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Grant Reward / Buff',
    badge: 'LOOT',
    description: 'Award catalog Items, Gold, XP, or Buffs to the party.',
    tone: 'ok',
    defaultData: () => ({ itemId: '', quantity: 1, gold: 0, xp: 0, reason: '' })
  },
  {
    kind: 'faction_shift',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Faction / Rumor Shift',
    badge: 'FACTION',
    description: 'Shift Faction power or post a notice/rumor to the World Board.',
    tone: 'ok',
    defaultData: () => ({ factionId: '', powerDelta: 5, boardMessage: '' })
  },
  {
    kind: 'unlock_knowledge',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Reveal Knowledge',
    badge: 'LORE',
    description: 'Reveal a World Knowledge / Lore entry and record it in the journal.',
    tone: 'ok',
    defaultData: () => ({ knowledgeKey: '', text: '' })
  },
  {
    kind: 'spawn_entity',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Spawn Entity',
    badge: 'SPAWN',
    description: 'Stamp a World NPC or Bestiary creature onto a Place mid-scene.',
    tone: 'alert',
    defaultData: () => ({ monsterId: '', placeKey: '', count: 1 })
  },
]
