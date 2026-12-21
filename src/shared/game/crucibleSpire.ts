/**
 * Shared pure progression rules for "The Crucible Spire" (100-Floor Battle Tower POC).
 * Used both by the World Preset generator and unit tests.
 */

export const CRUCIBLE_MAX_FLOORS = 100
export const CRUCIBLE_SANCTUARY_INTERVAL = 5
export const CRUCIBLE_BOSS_INTERVAL = 10

export const CRUCIBLE_ARENA_RECIPES = [
  { id: 'builtin:arena:colosseum', label: 'Colosseum Pit' },
  { id: 'builtin:arena:lava-crucible', label: 'Molten Crucible' },
  { id: 'builtin:arena:frost-ring', label: 'Frost Ring' },
  { id: 'builtin:arena:sky-spire', label: 'Sky Spire Terrace' }
] as const

export interface CrucibleFloorPlan {
  floor: number
  recipeId: string
  arenaLabel: string
  seed: number
  isBossFloor: boolean
  isSanctuaryAfter: boolean
  enemyCount: number
  title: string
}

/** Deterministically derives arena biome, seed, encounter count, and milestones for Floors 1..100. */
export function crucibleFloorPlan(rawFloor: number, worldSeed = 1337): CrucibleFloorPlan {
  const floor = Math.max(1, Math.min(CRUCIBLE_MAX_FLOORS, Math.floor(rawFloor)))
  const arena = CRUCIBLE_ARENA_RECIPES[(floor - 1) % CRUCIBLE_ARENA_RECIPES.length]
  const isBossFloor = floor % CRUCIBLE_BOSS_INTERVAL === 0
  const isSanctuaryAfter = floor % CRUCIBLE_SANCTUARY_INTERVAL === 0 || floor >= CRUCIBLE_MAX_FLOORS
  const enemyCount = isBossFloor ? 1 : Math.min(4, 1 + Math.floor((floor - 1) / 15))
  const seed = ((floor * 7919 + worldSeed) >>> 0) || 1
  const title = isBossFloor ? `BOSS · ${arena.label}` : arena.label
  return {
    floor,
    recipeId: arena.id,
    arenaLabel: arena.label,
    seed,
    isBossFloor,
    isSanctuaryAfter,
    enemyCount,
    title
  }
}
