import type { StoryNodeCatalogEntry } from '../types'
import { WORLD_META_CTX } from './contexts'

export const TRIGGER_LEAF_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'trigger_damage',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Deal Damage',
    badge: 'DMG',
    description: 'Deal damage (flat number or dice formula like 2d6) to the triggering actor.',
    tone: 'alert',
    defaultData: () => ({ damageAmount: '10', damageType: 'piercing' })
  },
  {
    kind: 'trigger_heal',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Heal Actor',
    badge: 'HEAL',
    description: 'Restore health (flat number or dice formula) to the triggering actor.',
    tone: 'ok',
    defaultData: () => ({ healAmount: '25' })
  },
  {
    kind: 'trigger_buff',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Apply Buff',
    badge: 'BUFF',
    description: 'Apply a catalog Buff / status condition to the triggering actor.',
    tone: 'accent',
    defaultData: () => ({ buffId: '' })
  },
  {
    kind: 'trigger_loot',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Roll Loot Table',
    badge: 'LOOT',
    description: 'Roll a stored Loot Table and award its items/gold to the actor.',
    tone: 'ok',
    defaultData: () => ({ lootTableId: '' })
  },
  {
    kind: 'trigger_combat',
    category: 'leaf',
    contexts: WORLD_META_CTX,
    label: 'Start Combat',
    badge: 'FIGHT',
    description: 'Initiate turn-based combat against a creature/blueprint.',
    tone: 'alert',
    defaultData: () => ({ monsterId: '' })
  }
]
