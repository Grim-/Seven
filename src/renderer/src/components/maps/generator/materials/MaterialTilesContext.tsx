import { createContext, useContext } from 'react'
import type { Tileset } from '@shared/maps'
import { mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import type { TileBlend } from '@shared/spriteAtlas'
import { terrainPicture } from '@shared/tilesetBlend'
import { TilesetTileThumb } from '../../TilesetTileThumb'

/** What map gen material swatches draw with: the active tileset, its picture's blend data and each material's terrain. */
export interface MaterialTilesValue {
  tileset: Tileset | null
  /** The tileset picture's blend data; null when it has none. */
  blend: TileBlend | null
  /** Tile code → blend terrain name (Map Output's choices on top of the picture's links). */
  terrainOf: Record<number, string>
}

export const MaterialTilesContext = createContext<MaterialTilesValue>({ tileset: null, blend: null, terrainOf: {} })

export const useMaterialTiles = () => useContext(MaterialTilesContext)

/** The blend terrain names the active tileset picture offers. */
export function useBlendTerrains(): string[] {
  const { blend } = useMaterialTiles()
  return blend ? blend.terrains.map((t) => t.name) : []
}

/** GID of the tile picturing `terrainName` in the tileset picture's blend data; null when it has none. */
export function terrainPictureGid(terrainName: string, tileset: Tileset | null, blend: TileBlend | null): number | null {
  if (!blend) return null
  const tile = terrainPicture(blend, blend.terrains.findIndex((t) => t.name === terrainName))
  return tile === null ? null : tile + (tileset?.first ?? 1)
}

/** A terrain's picture tile from the active tileset (dashed when the picture has none for it). */
export function TerrainTile({ terrain, size, fallbackColor }: { terrain: string | null; size: number; fallbackColor?: string }) {
  const { tileset, blend } = useMaterialTiles()
  const gid = terrain ? terrainPictureGid(terrain, tileset, blend) : null
  if (gid === null) {
    return (
      <div
        className="h-full w-full border border-dashed border-warn/60 tone-well-60"
        style={fallbackColor ? { backgroundColor: fallbackColor } : undefined}
      />
    )
  }
  return (
    <TilesetTileThumb
      tileset={tileset}
      gid={gid}
      fallbackClass="tone-well-60"
      fallbackColor={fallbackColor}
      size={size}
    />
  )
}

/** A material drawn as its mapped terrain's tile (falls back to its material colour while loading; Empty shows a subtle void swatch). */
export function MaterialTile({ materialId, size }: { materialId: string; size: number }) {
  const { terrainOf } = useMaterialTiles()
  const mat = mapGenMaterialRegistry.get(materialId)
  if (mat && mat.code === 0) {
    return <div className="h-full w-full border border-dashed border-line/50 tone-well-40" />
  }
  const fallbackColor = mat
    ? `rgb(${Math.round(mat.color[0] * 255)} ${Math.round(mat.color[1] * 255)} ${Math.round(mat.color[2] * 255)} / ${mat.color[3]})`
    : undefined
  return <TerrainTile terrain={mat ? (terrainOf[mat.code] ?? null) : null} fallbackColor={fallbackColor} size={size} />
}
