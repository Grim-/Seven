import { createContext, useContext } from 'react'
import type { Tileset } from '@shared/maps'
import { mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import type { ParsedWangTileset } from 'agent_map_gen'
import { WANG_TERRAIN_DATA } from 'agent_map_gen/terrainWangData.js'
import { TilesetTileThumb } from '../../TilesetTileThumb'

/** What map gen material swatches draw with: the active tileset and each material's terrain. */
export interface MaterialTilesValue {
  tileset: Tileset | null
  customWang: ParsedWangTileset | null
  setCustomWang: (parsed: ParsedWangTileset | null) => void
  /** Tile code → Wang terrain name (Map Output's choices on top of name auto-match). */
  terrainOf: Record<number, string>
  /** Terrain names the active Wang set offers. */
  terrains: readonly string[]
}

export const MaterialTilesContext = createContext<MaterialTilesValue>({
  tileset: null,
  customWang: null,
  setCustomWang: () => undefined,
  terrainOf: {},
  terrains: WANG_TERRAIN_DATA.colors
})

export const useMaterialTiles = () => useContext(MaterialTilesContext)

/** GID of a solid tile of `terrainName` in the active Wang set (custom `.tsx` first, then the bundled set). */
export function solidGidForTerrain(terrainName: string, tileset: Tileset | null, customWang: ParsedWangTileset | null): number {
  const firstGid = tileset?.first ?? 1
  if (customWang) {
    const idx = customWang.index[terrainName]
    const solids = idx !== undefined ? customWang.solid.get(idx) : undefined
    if (solids && solids.length > 0) return solids[0] + firstGid
  }
  const idx = WANG_TERRAIN_DATA.colors.indexOf(terrainName)
  if (idx >= 0) {
    const solids = (WANG_TERRAIN_DATA.solid as Record<string, number[]>)[String(idx)]
    if (solids && solids.length > 0) return solids[0] + firstGid
  }
  return firstGid
}

/** A terrain's real tile from the active tileset. */
export function TerrainTile({ terrain, size }: { terrain: string | null; size: number }) {
  const { tileset, customWang } = useMaterialTiles()
  if (!terrain) return <div className="h-full w-full border border-dashed border-warn/60 tone-well-60" />
  return (
    <TilesetTileThumb tileset={tileset} gid={solidGidForTerrain(terrain, tileset, customWang)} fallbackClass="tone-well-60" size={size} />
  )
}

/** A material drawn as its mapped terrain's tile (dashed warning outline when unmatched). */
export function MaterialTile({ materialId, size }: { materialId: string; size: number }) {
  const { terrainOf } = useMaterialTiles()
  const code = mapGenMaterialRegistry.get(materialId)?.code
  return <TerrainTile terrain={code === undefined ? null : (terrainOf[code] ?? null)} size={size} />
}
