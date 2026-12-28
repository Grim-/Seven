import type { SpriteAtlasMeta, TileBlend } from '@shared/spriteAtlas'

/** A tileset sheet's data file, as bundled beside its picture. */
export interface TilesetMetaFile {
  name: string
  image: string
  tileWidth: number
  tileHeight: number
  columns?: number
  tileCount?: number
  margin?: number
  spacing?: number
  /** The terrain type of tiles `terrainTiles` doesn't list. */
  terrainDefault?: string
  /** Tile indexes in the sheet by their terrain type id. */
  terrainTiles?: Record<string, number[]>
  /** Which of the sheet's blend terrains draws each map generator material, by material id. */
  materialTerrains?: Record<string, string>
  /** How the sheet's tiles blend: its terrains and each tile's corners. */
  blend?: TileBlend
}

/** A sheet data file as a picture's atlas: its grid and each tile's terrain type. */
export function bundledAtlas(meta: TilesetMetaFile): SpriteAtlasMeta {
  const tileTerrain: Record<number, string> = {}
  for (const [type, tiles] of Object.entries(meta.terrainTiles ?? {})) for (const index of tiles) tileTerrain[index] = type
  return {
    mode: 'grid',
    tileSize: { w: meta.tileWidth, h: meta.tileHeight },
    margin: meta.margin ?? 0,
    spacing: meta.spacing ?? 0,
    bleedInset: 0,
    sprites: [],
    tileTerrain,
    ...(meta.terrainDefault ? { terrainDefault: meta.terrainDefault } : {}),
    bundledSheet: meta.name,
    materialTerrains: { ...(meta.materialTerrains ?? {}) },
    ...(meta.blend ? { blend: meta.blend } : {})
  }
}
