import type { ComponentRecord, PerformResult } from './core'
import type { LockInfo } from './interfaces/Lock'

/** What the loot window shows: a container, a lock, or a fallen character's bag, beside the looter's own. */
export interface ContainerItemView {
  uid: string
  itemId: string
  name: string
  image: string | null
  description: string
  quantity: number
  record: ComponentRecord
}

export interface ContainerViewResult {
  sourceKind: 'object' | 'npc'
  title: string
  locked: boolean
  lockInfo: LockInfo | null
  gold: number
  capacity: number
  items: ContainerItemView[]
  actorGold: number
  actorItems: ContainerItemView[]
}

/** What a verb was performed on: a placed map object, or a fallen character by its NPC ref. */
export type PerformTarget = { placed: { map: string; id: string } } | { npc: string }

export interface PerformOutcome extends PerformResult {
  container: ContainerViewResult | null
}

