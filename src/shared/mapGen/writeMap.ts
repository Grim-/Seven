import { resolveMaterialTiles } from 'agent_map_gen'
import { blockingTileCodes, mapGenMaterialRegistry, materialTerrains, unlinkedMaterials, type MapGenMaterialDef } from '../extensions/mapGen/materials'
import type { MapData, Tileset } from '../maps'
import type { TileArea } from '../mapLayers/collision'
import type { SpriteAtlasMeta } from '../spriteAtlas'
import { pictureBlendTable } from '../tilesetBlend'
import type { MapGraphResult } from './nodes/result'

/** The tile size, in pixels, every generated map is made at. */
export const GENERATED_CELL = 32

/** The bundled terrain tileset every generated map paints with (`maps.ensureDefaultTileset`). */
export interface BundledTileset {
  name: string
  asset: { id: string }
  tile: Tileset['tile']
  columns: number
  count: number
  margin: number
  spacing: number
  bleedInset?: number
  wangAssetId?: string
  resolver?: string
}

/** The map's own copy of the bundled tileset, made when it has none. */
export function terrainTilesetFor(map: MapData, bundled: BundledTileset | null): Tileset | undefined {
  if (!bundled) return undefined
  return (
    map.tilesets.find((t) => t.image === bundled.asset.id || t.name === bundled.name) ?? {
      id: crypto.randomUUID(),
      name: bundled.name,
      image: bundled.asset.id,
      first: 1,
      tile: bundled.tile,
      columns: bundled.columns,
      count: bundled.count,
      margin: bundled.margin,
      spacing: bundled.spacing,
      ...(bundled.bleedInset ? { bleedInset: bundled.bleedInset } : {}),
      ...(bundled.wangAssetId ? { wangAssetId: bundled.wangAssetId } : {}),
      ...(bundled.resolver ? { resolver: bundled.resolver } : {})
    }
  )
}

/**
 * Tile code → blend terrain each material is drawn with on a tileset picture: the terrain the picture links it to
 * (its `materialTerrains`) or `chosen` (Map Output's pick), when the picture has that terrain.
 */
export function drawnTerrains(materials: readonly MapGenMaterialDef[], atlas: SpriteAtlasMeta | null | undefined, chosen: Record<string, string> | undefined): Record<number, string> {
  const has = new Set(pictureBlendTable(atlas).colors)
  return Object.fromEntries(Object.entries(materialTerrains(materials, atlas?.materialTerrains, chosen)).filter(([, name]) => has.has(name)))
}

/**
 * A graph's Map as ground tiles of the tileset picture's own blend table (`drawnTerrains`). `unlinked` lists
 * materials the map uses that draw with no terrain; their tiles are drawn as the map edge's terrain.
 */
export function graphResultTiles(out: MapGraphResult, atlas: SpriteAtlasMeta | null | undefined) {
  const materials = mapGenMaterialRegistry.list()
  const terrainOf = drawnTerrains(materials, atlas, out.terrains)
  return { ...groundTilesIn(out, atlas)({ column: 0, row: 0, columns: out.map.width, rows: out.map.height }), unlinked: unlinkedMaterials(materials, out.map.tiles, terrainOf) }
}

/**
 * A graph's Map drawn as ground tiles an area at a time (`resolveMaterialTiles` over the area): each area's tiles, row by
 * row, come out as drawing the whole map gives them there, reading the Map only as far past the area as blends reach
 * (`TILE_READ_REACH`). `out` may be part of a bigger result (`origin`: where its top-left cell lies in it): its tiles are
 * then drawn as over the whole, given it reaches that far past each area asked (or to the whole's edge).
 */
export function groundTilesIn(
  out: Pick<MapGraphResult, 'map' | 'terrains' | 'goBetween'>,
  atlas: SpriteAtlasMeta | null | undefined,
  origin: { column: number; row: number } = { column: 0, row: 0 }
): (area: TileArea) => ReturnType<typeof resolveMaterialTiles> {
  const materials = mapGenMaterialRegistry.list()
  const options = { firstGid: 1, terrainOf: drawnTerrains(materials, atlas, out.terrains), blocking: blockingTileCodes(materials), goBetween: out.goBetween, wangData: pictureBlendTable(atlas), origin: { x: origin.column, y: origin.row } }
  return (area) => resolveMaterialTiles(out.map, { ...options, area: { x: area.column, y: area.row, width: area.columns, height: area.rows } })
}


