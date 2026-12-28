import { ExtensionRegistry, type RegisteredExtension } from '../registry'

/** What a material is like, for selection and fills. Whether it can be walked comes from its `collision`. */
export type MapGenMaterialTag = 'liquid' | 'hot' | 'solid'

/** A material quality a selection can ask about: a tag, or `walkable` (no collision type). */
export type MapGenMaterialQuality = MapGenMaterialTag | 'walkable'

/**
 * A logical surface (Grass, Sand, Lava…), independent of any tileset. Each tileset's picture says which of its
 * terrains draws it (`SpriteAtlasMeta.materialTerrains`); a graph's Map Output can pick another.
 */
export interface MapGenMaterialDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly tags: readonly MapGenMaterialTag[]
  /** The collision type (a registered collision type id) its ground gets; none is passable. */
  readonly collision?: string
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

/** Whether a material has this quality. */
export function materialIs(material: MapGenMaterialDef, quality: MapGenMaterialQuality): boolean {
  return quality === 'walkable' ? !material.collision : material.tags.includes(quality)
}

/** Tile codes that block movement (those with a collision type). */
export function blockingTileCodes(materials: readonly MapGenMaterialDef[]): number[] {
  return materials.filter((m) => m.collision).map((m) => m.code)
}

/**
 * Tile code → terrain: the tileset's links (`linked`: material id → its terrain, from the tileset picture's
 * `materialTerrains`), with the terrains `chosen` per material id (Map Output's pick) on top. Materials with
 * neither are left out (`unlinkedMaterials` lists the ones a map uses).
 */
export function materialTerrains(
  materials: readonly MapGenMaterialDef[],
  linked: Record<string, string> | undefined,
  chosen: Record<string, string> | undefined
): Record<number, string> {
  const byId = { ...(linked ?? {}), ...(chosen ?? {}) }
  const out: Record<number, string> = {}
  for (const m of materials) if (byId[m.id]) out[m.code] = byId[m.id]
  return out
}

/** The materials on a map (by its tile codes) that draw with no terrain: neither linked by the tileset nor picked. */
export function unlinkedMaterials(materials: readonly MapGenMaterialDef[], tiles: ArrayLike<number>, terrainOf: Record<number, string>): MapGenMaterialDef[] {
  const used = new Set<number>()
  for (let i = 0; i < tiles.length; i++) if (tiles[i]) used.add(tiles[i])
  return materials.filter((m) => used.has(m.code) && !terrainOf[m.code])
}

/** Biome rules with per-instance material overrides applied (rule id → material id). */
export function biomeRulesWith(
  biome: MapGenBiomeDef,
  overrides: Record<string, string> | undefined
): MapGenBiomeRule[] {
  return biome.rules.map((rule) => ({ ...rule, material: overrides?.[rule.id] ?? rule.material }))
}
