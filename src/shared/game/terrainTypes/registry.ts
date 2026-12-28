import { ExtensionRegistry, type RegisteredExtension } from '../../extensions/registry'

/** A terrain type (land, water…): what a tile is as ground. Map cells never span two groups. */
export interface TerrainTypeDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description?: string
  /** Terrain types in one group (all the kinds of land, all the kinds of water) can share a map cell. */
  readonly group: string
  readonly order?: number
}

export const terrainTypeRegistry = new ExtensionRegistry<TerrainTypeDef>('terrainTypes')

export function registerTerrainType(def: TerrainTypeDef, ownerId?: string | null): () => void {
  return terrainTypeRegistry.register(def, ownerId ?? null)
}

export function terrainTypeOf(id: string): TerrainTypeDef | null {
  return terrainTypeRegistry.get(id) ?? null
}

export function listTerrainTypes(): readonly TerrainTypeDef[] {
  return terrainTypeRegistry.list()
}
