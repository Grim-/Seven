import type { GameEntity } from './GameEntity'

/** What a piece is given to carry out a verb headless: who acts, what was asked, and the world services it may use. */
export interface PerformContext {
  /** Who acts. */
  actor: GameEntity
  /** What the verb was asked with, such as the unlock method or the item to take. */
  args: Record<string, unknown>
  /** One die roll, so the engine, a test or a replay decides the randomness. */
  rollDie: (sides: number) => number
  /** Rolls a loot table: null when there is no such table. */
  rollLoot: (table: string) => { gold: number; items: { itemId: string; quantity: number }[] } | null
  /** Sets one of the performing thing's own flags (the flags its states read). */
  setFlag: (key: string, value: boolean) => void
}

/** How a verb went, in words for whoever asked. */
export interface PerformResult {
  ok: boolean
  message: string
}

/** Something a thing can do or have done to it headless: a wire, a board, a trigger or its own mind fires it by id. */
export interface Act {
  id: string
  /** Short, for agents and wire pickers: "Unlock", "Lock". */
  label: string
  /** Whether it can be done right now (Unlock only while locked). */
  available: boolean
}
