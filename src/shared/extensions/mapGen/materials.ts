import { ExtensionRegistry, type RegisteredExtension } from '../registry'

/** What a material is like. Collision comes from `walkable`; `liquid` / `hot` / `solid` are for selection and fills. */
export type MapGenMaterialTag = 'walkable' | 'liquid' | 'hot' | 'solid'

/**
 * A logical surface (Grass, Sand, Lava…), independent of any tileset. Tilesets map onto it in the
 * Wang node: `match` lists terrain names tried in order; the first one the tileset has wins.
 */
export interface MapGenMaterialDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly tags: readonly MapGenMaterialTag[]
  readonly match: readonly string[]
  /** Fixed number this material is as a value (Int), never reused; 0 is Empty. */
  readonly code: number
  /** Its colour, R, G, B, A each 0–1. */
  readonly color: readonly [number, number, number, number]
  /** How hard it is to cross (1 = normal). */
  readonly moveCost?: number
  /** How hot it is (0 = not at all). */
  readonly heat?: number
  readonly order?: number
}

/** A Tile or Biome refused because another already has its code. */
export interface MapGenCodeConflict {
  registry: string
  id: string
  code: number
  takenBy: string
}

const conflicts: MapGenCodeConflict[] = []
const conflictListeners = new Set<() => void>()

/** Tiles and Biomes refused for a taken code. */
export const mapGenCodeConflicts = (): readonly MapGenCodeConflict[] => conflicts

export function subscribeMapGenCodeConflicts(listener: () => void): () => void {
  conflictListeners.add(listener)
  return () => conflictListeners.delete(listener)
}

/** Registers `def` unless another entry of `registry` already has its code; then records the conflict instead. */
function registerCoded<T extends RegisteredExtension & { code: number }>(
  registry: ExtensionRegistry<T>,
  def: T,
  ownerId: string | null
): () => void {
  const taken = registry.list().find((d) => d.code === def.code && d.id !== def.id)
  if (!taken) return registry.register(def, ownerId)
  conflicts.push({ registry: registry.name, id: def.id, code: def.code, takenBy: taken.id })
  for (const fn of conflictListeners) fn()
  return () => undefined
}

export const mapGenMaterialRegistry = new ExtensionRegistry<MapGenMaterialDef>('mapGenMaterials')

export function registerMapGenMaterial(def: MapGenMaterialDef, ownerId?: string | null): () => void {
  return registerCoded(mapGenMaterialRegistry, def, ownerId ?? null)
}

/** The material with this code, else Empty (code 0). */
export const materialOfCode = (code: number): MapGenMaterialDef | undefined =>
  mapGenMaterialRegistry.list().find((m) => m.code === code) ?? mapGenMaterialRegistry.list().find((m) => m.code === 0)

export type MapGenCoastBand = 'sea' | 'shallows' | 'beach' | 'land'

export type MapGenBiomeCondition =
  | { field: string; gt?: number; gte?: number; lt?: number; lte?: number }
  | { band: MapGenCoastBand }

/** One biome rule: cells meeting every condition get `material`. Rules are tried in order; first match wins. */
export interface MapGenBiomeRule {
  id: string
  label: string
  material: string
  when: MapGenBiomeCondition[]
}

/** A named rule set that paints materials from fields. Instances override rule materials per node. */
export interface MapGenBiomeDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly rules: readonly MapGenBiomeRule[]
  /** Material beyond the map edge (sea for overworlds, wall for dungeons). */
  readonly edge: string
  /** Fixed number this biome is as a value (Int), never reused; 0 is None. */
  readonly code: number
  readonly order?: number
}

export const mapGenBiomeRegistry = new ExtensionRegistry<MapGenBiomeDef>('mapGenBiomes')

export function registerMapGenBiome(def: MapGenBiomeDef, ownerId?: string | null): () => void {
  return registerCoded(mapGenBiomeRegistry, def, ownerId ?? null)
}

/** The biome with this code, else None (code 0). */
export const biomeOfCode = (code: number): MapGenBiomeDef | undefined =>
  mapGenBiomeRegistry.list().find((b) => b.code === code) ?? mapGenBiomeRegistry.list().find((b) => b.code === 0)

/** Tile codes that block movement (no `walkable` tag). */
export function blockingTileCodes(materials: readonly MapGenMaterialDef[]): number[] {
  return materials.filter((m) => !m.tags.includes('walkable')).map((m) => m.code)
}

/** Default terrain per material: the first `match` name present in `terrains`. Unmatched materials are left out. */
export function autoMatchTerrains(
  materials: readonly MapGenMaterialDef[],
  terrains: readonly string[]
): Record<string, string> {
  const have = new Set(terrains)
  const out: Record<string, string> = {}
  for (const m of materials) {
    const hit = m.match.find((name) => have.has(name))
    if (hit) out[m.id] = hit
  }
  return out
}

/**
 * Tile code → terrain: name auto-match against `terrains`, with the terrains `chosen` per material
 * id (Map Output's Wang mapping) on top.
 */
export function materialTerrains(
  materials: readonly MapGenMaterialDef[],
  terrains: readonly string[],
  chosen: Record<string, string> | undefined
): Record<number, string> {
  const byId = { ...autoMatchTerrains(materials, terrains), ...(chosen ?? {}) }
  const out: Record<number, string> = {}
  for (const m of materials) if (byId[m.id]) out[m.code] = byId[m.id]
  return out
}

/** Biome rules with per-instance material overrides applied (rule id → material id). */
export function biomeRulesWith(
  biome: MapGenBiomeDef,
  overrides: Record<string, string> | undefined
): MapGenBiomeRule[] {
  return biome.rules.map((rule) => ({ ...rule, material: overrides?.[rule.id] ?? rule.material }))
}
