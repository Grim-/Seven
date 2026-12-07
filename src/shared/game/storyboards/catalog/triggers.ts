import type { StoryNodeCatalogEntry } from '../types'
import { ALL_CTX } from './contexts'

export const TRIGGER_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  // ── Character Actions ──
  {
    kind: 'trigger_damage',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Health & Status',
    contexts: ALL_CTX,
    label: 'Deal Damage',
    badge: 'DMG',
    description: 'Deal damage (flat number or dice formula like 2d6) to any character, party, or {{var}}.',
    tone: 'alert',
    defaultData: () => ({ actorRef: '@player', damageAmount: '10', damageType: 'piercing' })
  },
  {
    kind: 'trigger_heal',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Health & Status',
    contexts: ALL_CTX,
    label: 'Heal Character',
    badge: 'HEAL',
    description: 'Restore health (flat number or dice formula) to any character, party, or {{var}}.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@player', healAmount: '25' })
  },
  {
    kind: 'trigger_buff',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Health & Status',
    contexts: ALL_CTX,
    label: 'Modify Buff / Status',
    badge: 'BUFF',
    description: 'Apply, remove, strip stacks, or adjust duration of a catalog Buff on a character.',
    tone: 'accent',
    defaultData: () => ({ actorRef: '@player', buffId: '', buffAction: 'apply', buffStacks: 1, buffRounds: 0 })
  },
  {
    kind: 'char_stat',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Stats & Resources',
    contexts: ALL_CTX,
    label: 'Modify Stat / Refill',
    badge: 'STAT',
    description: 'Adjust a character stat/resource delta or refill a resource pool (mana, stamina, slots).',
    tone: 'cyan',
    defaultData: () => ({ actorRef: '@player', statAction: 'modify', statKey: '', statDelta: '+1' })
  },
  {
    kind: 'char_inventory',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Inventory & Growth',
    contexts: ALL_CTX,
    label: 'Give / Take Item & Gold',
    badge: 'ITEM',
    description: 'Give or remove catalog items and gold on any character or party.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@player', inventoryAction: 'give', itemId: '', quantity: 1, gold: 0, reason: '' })
  },
  {
    kind: 'char_xp',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Inventory & Growth',
    contexts: ALL_CTX,
    label: 'Award XP',
    badge: 'XP',
    description: 'Award experience points to a character or the entire party.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@party:all', xp: 100, reason: '' })
  },
  {
    kind: 'grant_reward',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Inventory & Growth',
    contexts: ALL_CTX,
    label: 'Grant Reward Bundle',
    badge: 'REWARD',
    description: 'Award catalog Items, Gold, and XP together with a celebratory banner.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '@player', itemId: '', quantity: 1, gold: 0, xp: 0, reason: '' })
  },
  {
    kind: 'char_mortality',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Party & Presence',
    contexts: ALL_CTX,
    label: 'Kill / Revive Character',
    badge: 'LIFE',
    description: 'Kill, revive, or toggle fallen state on a character or World NPC.',
    tone: 'alert',
    defaultData: () => ({ actorRef: '', mortalityAction: 'revive' })
  },
  {
    kind: 'char_party',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Party & Presence',
    contexts: ALL_CTX,
    label: 'Recruit / Dismiss Party',
    badge: 'PARTY',
    description: 'Add a Character Sheet to the active Party or dismiss them.',
    tone: 'accent',
    defaultData: () => ({ actorRef: '', partyAction: 'recruit' })
  },
  {
    kind: 'move_actor',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Party & Presence',
    contexts: ALL_CTX,
    label: 'Move Character / NPC',
    badge: 'MOVE',
    description: 'Move an NPC or party member to a Place or Map.',
    tone: 'ok',
    defaultData: () => ({ actorRef: '', placeKey: '' })
  },
  {
    kind: 'char_save_roll',
    category: 'leaf',
    menuGroup: 'Character Actions',
    menuSubgroup: 'Checks & Saves',
    contexts: ALL_CTX,
    label: 'Saving Throw',
    badge: 'SAVE',
    description: 'Force a character Saving Throw vs DC and branch to Pass or Fail.',
    tone: 'accent',
    defaultData: () => ({ actorRef: '@player', checkId: 'dexterity', dc: 13 })
  },
  // ── World & Trigger Combat/Loot ──
  {
    kind: 'trigger_loot',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    contexts: ALL_CTX,
    label: 'Roll Loot Table',
    badge: 'LOOT',
    description: 'Roll a stored Loot Table and award its items/gold to the target actor.',
    tone: 'ok',
    defaultData: () => ({ lootTableId: '', actorRef: '@player' })
  },
  {
    kind: 'trigger_combat',
    category: 'leaf',
    menuGroup: 'World & Triggers',
    menuSubgroup: 'Encounters & Shops',
    contexts: ALL_CTX,
    label: 'Start Combat',
    badge: 'FIGHT',
    description: 'Initiate turn-based combat against a creature or blueprint.',
    tone: 'alert',
    defaultData: () => ({ monsterId: '' })
  }
]
