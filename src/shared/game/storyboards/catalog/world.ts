import { CREATURE_TEMPLATES, ITEM_TEMPLATES } from '../../templateKinds'
import { MUTATIONS_EXPORTS, SHEET_EXPORTS, STORYBOARD_EXPORTS } from '../exports'
import type { StoryNodeCatalogEntry } from '../types'

export const WORLD_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'world_mutation',
    exports: { mutations: MUTATIONS_EXPORTS },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Batch World Mutations',
    badge: 'MUTATE',
    description: 'Atomically mutate flags, places, NPCs, map layers, or factions in one step.',
    tone: 'ok',
    defaultData: () => ({ mutations: [] })
  },
  {
    kind: 'update_place',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Update Place',
    badge: 'PLACE',
    description: 'Update a World Place’s current state, description, or artwork.',
    tone: 'ok',
    defaultData: () => ({ placeKey: '', placeNow: '', placeLooks: '' })
  },
  {
    kind: 'update_region',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Update Region',
    badge: 'REGION',
    description: 'Update a World Region’s summary or state.',
    tone: 'ok',
    defaultData: () => ({ regionKey: '', regionSummary: '' })
  },
  {
    kind: 'set_object_flag',
    exports: { mapId: 'map' },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Set Map Object Flag',
    badge: 'OBJ',
    description: 'Flip a switch, lock, or state flag on a specific Map Object.',
    tone: 'ok',
    defaultData: () => ({ mapId: '', objectId: '', flag: 'opened', varValue: 'true' })
  },
  {
    kind: 'toggle_map_layer',
    exports: { mapId: 'map' },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Toggle Map Layer',
    badge: 'LAYER',
    description: 'Show, hide, or change collision on a Map layer (secret doors, bridges, fog).',
    tone: 'ok',
    defaultData: () => ({ mapId: '', layerId: '', layerVisible: true })
  },
  {
    kind: 'log_almanac',
    exports: { actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Log Almanac / Chronicle',
    badge: 'ALMANAC',
    description: 'Post a lasting historical entry to the World Almanac and Board.',
    tone: 'ok',
    defaultData: () => ({ text: '' })
  },
  {
    kind: 'unlock_knowledge',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'World State',
    label: 'Reveal Knowledge / Lore',
    badge: 'LORE',
    description: 'Reveal a World Knowledge / Codex entry and record it in the journal.',
    tone: 'ok',
    defaultData: () => ({ knowledgeKey: '', text: '' })
  },
  {
    kind: 'do_verb',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Triggers & Events',
    label: 'Do verb',
    badge: 'VERB',
    description: 'Perform an action offered by a map object.',
    tone: 'accent',
    defaultData: () => ({})
  },
  {
    kind: 'run_pieces',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Triggers & Events',
    label: 'Run pieces',
    badge: 'EFFECT',
    description: 'Run effect pieces from the caller on a character or party.',
    tone: 'accent',
    defaultData: () => ({ pieces: [], actorRef: '@player' })
  },
  {
    kind: 'run_trigger_action',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Triggers & Events',
    label: 'Run Trigger Action',
    badge: 'TRIG',
    description: 'Execute any reusable Stored Trigger Action from the vault.',
    tone: 'accent',
    defaultData: () => ({ triggerActionId: '', actorRef: '@player' })
  },
  {
    kind: 'fire_event',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Triggers & Events',
    label: 'Activate World Event',
    badge: 'FIRE',
    description: 'Activate a World Meta-Event or regional crisis in the background.',
    tone: 'alert',
    defaultData: () => ({ eventId: '' })
  },
  {
    kind: 'emit_event',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Triggers & Events',
    label: 'Emit Trigger Signal',
    badge: 'EMIT',
    description: 'Emit a named ECS trigger event so listeners and world reactions respond.',
    tone: 'cyan',
    defaultData: () => ({ emitEventName: '', emitEventPayload: '' })
  },
  {
    kind: 'control_spawner',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Triggers & Events',
    label: 'Control Map Spawner',
    badge: 'SPAWNER',
    description: 'Enable, disable, trigger, or reset a Map Spawner.',
    tone: 'alert',
    defaultData: () => ({ mapId: '', spawnerId: '', spawnerAction: 'trigger' })
  },
  {
    kind: 'faction_shift',
    exports: { factionId: 'faction' },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Factions & World',
    label: 'Faction / Rumor Shift',
    badge: 'FACTION',
    description: 'Shift Faction power, diplomatic stance, or post a decree to the World Board.',
    tone: 'ok',
    defaultData: () => ({ factionId: '', powerDelta: 5, boardMessage: '' })
  },
  {
    kind: 'faction_authority',
    exports: { factionId: 'faction', actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Factions & World',
    label: 'Faction Authority / Rank',
    badge: 'RANK',
    description: 'Grant or revoke Faction authority, rank, and command powers.',
    tone: 'accent',
    defaultData: () => ({ factionId: '', authorityAction: 'grant', authorityTitle: 'Commander', authorityRank: 'officer', actorRef: '@player' })
  },
  {
    kind: 'travel_map',
    exports: { mapId: 'map' },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Travel & Time',
    label: 'Travel / Portal',
    badge: 'PORTAL',
    description: 'Transition the party to another Map, Place, or World.',
    tone: 'ok',
    defaultData: () => ({ targetWorldId: '', placeKey: '', mapId: '', travelMinutes: 0 })
  },
  {
    kind: 'advance_clock',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Travel & Time',
    label: 'Advance Clock / Rest',
    badge: 'CLOCK',
    description: 'Fast-forward World Almanac time or trigger Short / Long Rest.',
    tone: 'ok',
    defaultData: () => ({ clockAdvanceMinutes: 60, restKind: 'none' })
  },
  {
    kind: 'dialogue',
    exports: { speakerRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    label: 'Play View Dialogue',
    badge: 'TALK',
    description: 'Slide into Play View Hades dialogue with a speaker.',
    tone: 'ok',
    defaultData: () => ({ speakerRef: '', openingLine: '' })
  },
  {
    kind: 'meta_event',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    label: 'Meta-Event Confrontation',
    badge: 'EVENT',
    description: 'Launch an interactive Faction / World Meta-Event confrontation.',
    tone: 'alert',
    defaultData: () => ({ eventId: '', autoBegin: true })
  },
  {
    kind: 'spawn_entity',
    exports: { monsterId: CREATURE_TEMPLATES, factionId: 'faction' },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    label: 'Spawn Entity',
    badge: 'SPAWN',
    description: 'Stamp a World NPC or Bestiary creature onto a Place or Map mid-scene.',
    tone: 'alert',
    defaultData: () => ({ monsterId: '', placeKey: '', count: 1 })
  },
  {
    kind: 'open_shop',
    exports: { shopTableId: 'loot_table', shopStock: { list: ITEM_TEMPLATES } },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    label: 'Open Shop',
    badge: 'SHOP',
    description: 'Open a merchant shop stocked from catalog items or a loot table.',
    tone: 'ok',
    defaultData: () => ({ shopStock: [], shopTableId: '', buyRate: 1, sellRate: 0.5, text: '' })
  },
  {
    kind: 'open_stage',
    exports: { storyboardId: STORYBOARD_EXPORTS },
    category: 'leaf',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Stage & Audio',
    label: 'Open Storyboard Stage',
    badge: 'STAGE',
    description: 'Open the illustrated Storyboard Stage to play another Storyboard from any branch.',
    tone: 'accent',
    defaultData: () => ({ storyboardId: '' })
  }
]
