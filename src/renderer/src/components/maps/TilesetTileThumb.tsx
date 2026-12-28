import { memo, useEffect, useRef } from 'react'
import { resolveTilesetHandler } from '@shared/extensions/tilesets'
import type { Tileset } from '@shared/maps'
import type { TerrainSource } from '@shared/game/mapTerrain'
import { tileTerrainOf, type SpriteAtlasMeta, type TileBlend } from '@shared/spriteAtlas'
import { blendTable, plainTileAt, type BlendTable } from '@shared/tilesetBlend'
import { acquireAtlasImage } from '../../lib/atlasTexturePool'
import { assetUrl, useAsset } from '../../store/data'
import { cn } from '../../lib/cn'

export interface TerrainCatalogTile {
  id: string
  gid: number
  label: string
  /** The tileset it comes from (absent on the no-tileset list); the brush groups entries under it. */
  tileset?: Tileset
  /** The terrain type its tile is (the type's name). */
  group: string
  description: string
  /** Semantic fallback swatch when no tileset image is loaded yet */
  fallbackClass: string
}

export const SIMPLE_TERRAIN_CATALOG: TerrainCatalogTile[] = [
  { id: '1', gid: 1, label: 'Deep Ocean', group: 'Water', description: 'Open water (Water Voronoi domain).', fallbackClass: 'bg-tint-blue/80' },
  { id: '2', gid: 2, label: 'Shallow Water', group: 'Water', description: 'Coastal shallow water.', fallbackClass: 'bg-tint-cyan/75' },
  { id: '3', gid: 3, label: 'Sand Coast', group: 'Land', description: 'Sandy beach or desert.', fallbackClass: 'bg-tint-amber/75' },
  { id: '4', gid: 4, label: 'Grassland', group: 'Land', description: 'Open green grass.', fallbackClass: 'bg-ok/75' },
  { id: '5', gid: 5, label: 'Dense Forest', group: 'Land', description: 'Shaded woodland floor.', fallbackClass: 'bg-tint-green/80' },
  { id: '6', gid: 6, label: 'Mountain Rock', group: 'Stone', description: 'Rocky highland.', fallbackClass: 'bg-warn/70' },
  { id: '7', gid: 7, label: 'Stone Cobble', group: 'Stone', description: 'Paved courtyard or road.', fallbackClass: 'bg-dim/65' },
  { id: '8', gid: 8, label: 'Dungeon Wall', group: 'Dungeon', description: 'Solid dungeon wall.', fallbackClass: 'bg-well' },
  { id: '9', gid: 9, label: 'Collision Block', group: 'Dungeon', description: 'Impassable collision marker.', fallbackClass: 'bg-alert/75' }
]

/**
 * What the Paint brush offers: the entries of every tileset the map has, each under its own tileset. `tileset` and
 * `table` are the active tileset's (`table` set when it blends terrains).
 */
export interface TerrainCatalog {
  tileset: Tileset | null
  table: BlendTable | null
  items: TerrainCatalogTile[]
}

/** The terrain type name of a tile on a tileset picture; 'No terrain type' when it has none. */
function tileGroup(atlas: SpriteAtlasMeta | undefined, source: TerrainSource | null, index: number): string {
  const id = tileTerrainOf(atlas, index)
  return id ? (source?.terrainType(id)?.label ?? id) : 'No terrain type'
}

/** Whether a tileset's picture blends terrains. */
function blends(set: Tileset, atlas: SpriteAtlasMeta | undefined): atlas is SpriteAtlasMeta & { blend: TileBlend } {
  return Boolean(atlas?.blend && resolveTilesetHandler({ tileset: set, atlas })?.supportsAutoTile)
}

/** One tileset's brush entries: one per blend terrain (painting its plain tile) when its picture blends, else its tiles. */
function tilesetEntries(set: Tileset, atlas: SpriteAtlasMeta | undefined, source: TerrainSource | null): TerrainCatalogTile[] {
  if (blends(set, atlas)) {
    const { blend } = atlas
    return blend.terrains.flatMap((terrain, i): TerrainCatalogTile[] => {
      const plain = plainTileAt(blend, i)
      if (plain === null) return []
      return [{
        id: `${set.id}:${terrain.name}`,
        gid: plain + set.first,
        tileset: set,
        label: terrain.name.replace(/_/g, ' '),
        group: tileGroup(atlas, source, plain),
        description: `${terrain.name.replace(/_/g, ' ')}, blended into its neighbours.`,
        fallbackClass: 'tone-well-60'
      }]
    })
  }
  // A sheet that doesn't blend: its sliced tiles (capped only at 512 for DOM perf)
  const limit = Math.min(Math.max(set.count, 16), 512)
  const items: TerrainCatalogTile[] = []
  for (let i = 0; i < limit; i++) {
    items.push({
      id: `${set.id}_tile_${i}`,
      gid: set.first + i,
      tileset: set,
      label: `${set.name} #${i + 1}`,
      group: tileGroup(atlas, source, i),
      description: `Tile GID ${set.first + i} from ${set.name}.`,
      fallbackClass: 'bg-well'
    })
  }
  return items
}

/** The Paint brush's entries from every tileset a map has, with the active tileset's blend table. */
export function buildTerrainCatalog(
  tilesets: readonly Tileset[],
  active: Tileset | null,
  atlasOf: (set: Tileset) => SpriteAtlasMeta | undefined,
  source: TerrainSource | null
): TerrainCatalog {
  if (!active) return { tileset: null, table: null, items: SIMPLE_TERRAIN_CATALOG }
  const activeAtlas = atlasOf(active)
  return {
    tileset: active,
    table: blends(active, activeAtlas) ? blendTable(activeAtlas.blend) : null,
    items: tilesets.flatMap((set) => tilesetEntries(set, atlasOf(set), source))
  }
}

/** Acquires a pooled texture image and returns a release function (delegates to the bounded LRU `atlasTexturePool`). */
export function loadImageCached(url: string, onLoad: (img: HTMLImageElement) => void): () => void {
  return acquireAtlasImage(url, onLoad)
}

/**
 * Renders the ACTUAL pixel-art tile sliced straight from a `Tileset` image onto a crisp `<canvas>`!
 */
export const TilesetTileThumb = memo(function TilesetTileThumb({
  tileset,
  gid,
  fallbackClass,
  fallbackColor,
  size = 48,
  className
}: {
  tileset: Tileset | null
  gid: number
  fallbackClass: string
  fallbackColor?: string
  size?: number
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const asset = useAsset(tileset?.image ?? '')
  const url = asset ? assetUrl(asset) : ''

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !tileset || !url) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let alive = true
    const release = loadImageCached(url, (img) => {
      if (!alive) return
      const local = Math.max(0, gid - tileset.first)
      const cols = Math.max(1, tileset.columns)
      const sx = tileset.margin + (local % cols) * (tileset.tile.w + tileset.spacing)
      const sy = tileset.margin + Math.floor(local / cols) * (tileset.tile.h + tileset.spacing)
      const inset = Math.max(0, Math.min(2, tileset.bleedInset ?? 0))
      ctx.clearRect(0, 0, size, size)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, sx + inset, sy + inset, tileset.tile.w - inset * 2, tileset.tile.h - inset * 2, 0, 0, size, size)
    })
    return () => {
      alive = false
      release()
    }
  }, [tileset, gid, url, size])

  if (!tileset || !url) {
    return (
      <div
        className={cn('h-full w-full border border-line/40', fallbackClass, className)}
        style={fallbackColor ? { backgroundColor: fallbackColor } : undefined}
      />
    )
  }

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={fallbackColor ? { backgroundColor: fallbackColor } : undefined}
      className={cn('h-full w-full object-contain [image-rendering:pixelated]', className)}
    />
  )
})
