import { BUFF_TEMPLATES, CREATURE_TEMPLATES, ITEM_TEMPLATES } from '../../templateKinds'
import { SHEET_EXPORTS } from '../exports'
import type { StoryNodeCatalogEntry } from '../types'

export const TRIGGER_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  // ── Character Actions ──
  {
    kind: 'trigger_damage',
    exports: { damageType: 'damage_type', actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Health & Status',
    label: 'Deal Damage',
    badge: 'DMG',
    description: 'Deal damage (flat number or dice formula like 2d6) to any character, party, or {{var}}.',
    tone: 'alert',
    defaultData: () => ({ actorRef: '@player', damageAmount: '10', damageType: 'piercing' })
  },
  {
    kind: 'trigger_heal',
    exports: { actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Health & Status',
    label: 'Heal Character',
    badge: 'HEAL',
    description: 'Restore health (flat number or dice formula) to any character, party, or {{var}}.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@player', healAmount: '25' })
  },
  {
    kind: 'trigger_buff',
    exports: { buffId: BUFF_TEMPLATES, actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Health & Status',
    label: 'Modify Buff / Status',
    badge: 'BUFF',
    description: 'Apply, remove, strip stacks, or adjust duration of a catalog Buff on a character.',
    tone: 'accent',
    defaultData: () => ({ actorRef: '@player', buffId: '', buffAction: 'apply', buffStacks: 1, buffRounds: 0 })
  },
  {
    kind: 'char_stat',
    exports: { statKey: 'stat', actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Stats & Resources',
    label: 'Modify Stat / Refill',
    badge: 'STAT',
    description: 'Adjust a character stat/resource delta or refill a resource pool (mana, stamina, slots).',
    tone: 'cyan',
    defaultData: () => ({ actorRef: '@player', statAction: 'modify', statKey: '', statDelta: '+1' })
  },
  {
    kind: 'char_inventory',
    exports: { itemId: ITEM_TEMPLATES, actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Inventory & Growth',
    label: 'Give / Take Item & Gold',
    badge: 'ITEM',
    description: 'Give or remove catalog items and gold on any character or party.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@player', inventoryAction: 'give', itemId: '', quantity: 1, gold: 0, reason: '' })
  },
  {
    kind: 'char_xp',
    exports: { actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Inventory & Growth',
    label: 'Award XP',
    badge: 'XP',
    description: 'Award experience points to a character or the entire party.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@party:all', xp: 100, reason: '' })
  },
  {
    kind: 'grant_reward',
    exports: { itemId: ITEM_TEMPLATES },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Inventory & Growth',
    label: 'Grant Reward Bundle',
    badge: 'REWARD',
    description: 'Award catalog Items, Gold, and XP together with a celebratory banner.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@player', itemId: '', quantity: 1, gold: 0, xp: 0, reason: '' })
  },
  {
    kind: 'char_mortality',
    exports: { actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Party & Presence',
    label: 'Kill / Revive Character',
    badge: 'LIFE',
    description: 'Kill, revive, or toggle fallen state on a character or World NPC.',
    tone: 'alert',
    defaultData: () => ({ actorRef: '', mortalityAction: 'revive' })
  },
  {
    kind: 'char_party',
    exports: { actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Party & Presence',
    label: 'Recruit / Dismiss Party',
    badge: 'PARTY',
    description: 'Add a Character Sheet to the active Party or dismiss them.',
    tone: 'accent',
    defaultData: () => ({ actorRef: '', partyAction: 'recruit' })
  },
  {
    kind: 'move_actor',
    exports: { actorRef: SHEET_EXPORTS, mapId: 'map' },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Party & Presence',
    label: 'Move Character / NPC',
    badge: 'MOVE',
    description: 'Move an NPC or party member to a Place or Map.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '', placeKey: '' })
  },
  {
    kind: 'char_save_roll',
    exports: { checkId: 'check', actorRef: SHEET_EXPORTS },
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Checks & Saves',
    label: 'Saving Throw',
    badge: 'SAVE',
    description: 'Force a character Saving Throw vs DC and branch to Pass or Fail.',
    tone: 'accent',
    defaultData: () => ({ actorRef: '@player', checkId: 'dexterity', dc: 13 })
  },
  // ── World & Trigger Combat/Loot ──
  {
    kind: 'trigger_loot',
    exports: { lootTableId: 'loot_table' },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    label: 'Roll Loot Table',
    badge: 'LOOT',
    description: 'Roll a stored Loot Table and award its items/gold to the target actor.',
    tone: 'ok',
    defaultData: () => ({ lootTableId: '', actorRef: '@player' })
  },
  {
    kind: 'trigger_combat',
    exports: { monsterId: CREATURE_TEMPLATES },
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    label: 'Start Combat',
    badge: 'FIGHT',
    description: 'Initiate turn-based combat against a creature or blueprint.',
    tone: 'alert',
    defaultData: () => ({ monsterId: '' })
  }
]
