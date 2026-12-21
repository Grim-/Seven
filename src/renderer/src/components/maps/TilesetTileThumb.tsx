import { memo, useEffect, useRef } from 'react'
import { resolveTilesetHandler } from '@shared/extensions/tilesets'
import type { Tileset } from '@shared/maps'
import { acquireAtlasImage } from '../../lib/atlasTexturePool'
import { assetUrl, useAsset } from '../../store/data'
import { cn } from '../../lib/cn'

export interface TerrainCatalogTile {
  id: string
  gid: number
  label: string
  group: 'Water' | 'Land' | 'Stone' | 'Dungeon'
  description: string
  /** Semantic fallback swatch when no tileset image is loaded yet */
  fallbackClass: string
}

/**
 * Curated solid terrain tile entries matching `agent_map_gen`'s bundled Wang terrain tileset
 * (`localId` added to `tileset.first`, usually 1).
 */
export const WANG_TERRAIN_CATALOG: Omit<TerrainCatalogTile, 'gid'>[] = [
  // Water
  { id: '15748', label: 'Deep Ocean', group: 'Water', description: 'Open sea tile (blocks walking; belongs to Water Voronoi domain).', fallbackClass: 'bg-tint-blue/80' },
  { id: '17443', label: 'Ocean Swell', group: 'Water', description: 'Open ocean variant tile (Water Voronoi domain).', fallbackClass: 'bg-tint-blue/70' },
  { id: '15692', label: 'Deep Water', group: 'Water', description: 'Deep lake or river water.', fallbackClass: 'bg-tint-blue/75' },
  { id: '15689', label: 'Clear Water', group: 'Water', description: 'Mid-depth river or pond water.', fallbackClass: 'bg-tint-cyan/80' },
  { id: '15705', label: 'Sand Shallows', group: 'Water', description: 'Shallow turquoise coastal water along beaches.', fallbackClass: 'bg-tint-cyan/65' },
  { id: '15686', label: 'Dirt Shallows', group: 'Water', description: 'Shallow muddy riverbank water.', fallbackClass: 'bg-tint-cyan/55' },
  { id: '15699', label: 'Emerald Water', group: 'Water', description: 'Algae or enchanted green water.', fallbackClass: 'bg-ok/65' },
  { id: '19220', label: 'Bog Water', group: 'Water', description: 'Swamp and mire water.', fallbackClass: 'bg-tint-purple/60' },
  { id: '15702', label: 'Magma / Lava', group: 'Water', description: 'Molten volcanic hazard tile.', fallbackClass: 'bg-alert/80' },
  // Land
  { id: '15670', label: 'Coastal Sand', group: 'Land', description: 'Warm sandy shore or desert dune.', fallbackClass: 'bg-tint-amber/75' },
  { id: '15657', label: 'Grassland', group: 'Land', description: 'Lush temperate meadow grass.', fallbackClass: 'bg-ok/75' },
  { id: '15660', label: 'Sunlit Grass', group: 'Land', description: 'Bright highland or clearing grass.', fallbackClass: 'bg-ok/65' },
  { id: '15664', label: 'Forest Grass', group: 'Land', description: 'Deep shaded woodland grass.', fallbackClass: 'bg-tint-green/80' },
  { id: '15667', label: 'Withered Grass', group: 'Land', description: 'Dry autumn or blighted turf.', fallbackClass: 'bg-warn/65' },
  { id: '15632', label: 'Tan Dirt Road', group: 'Land', description: 'Packed earth path or dry trail.', fallbackClass: 'bg-tint-amber/60' },
  { id: '15635', label: 'Brown Dirt', group: 'Land', description: 'Rich soil and forest floor.', fallbackClass: 'bg-warn/70' },
  { id: '15638', label: 'Dark Earth', group: 'Land', description: 'Loam or scorched ground.', fallbackClass: 'bg-well' },
  { id: '15683', label: 'Tangled Roots', group: 'Land', description: 'Dense forest root ground.', fallbackClass: 'bg-warn/60' },
  { id: '15654', label: 'Wet Mud', group: 'Land', description: 'Soggy marsh or road mud.', fallbackClass: 'bg-warn/55' },
  { id: '15715', label: 'Cracked Earth', group: 'Land', description: 'Parched badlands clay.', fallbackClass: 'bg-tint-amber/55' },
  { id: '15673', label: 'Snowfield', group: 'Land', description: 'Fresh winter snow.', fallbackClass: 'bg-ink/75' },
  { id: '15676', label: 'Deep Snow', group: 'Land', description: 'Drifted alpine snowpack.', fallbackClass: 'bg-ink/85' },
  { id: '15708', label: 'Frozen Ice', group: 'Land', description: 'Solid glacial ice sheet.', fallbackClass: 'bg-tint-cyan/70' },
  { id: '15712', label: 'Melting Ice', group: 'Land', description: 'Thawing ice edge.', fallbackClass: 'bg-tint-cyan/50' },
  // Stone
  { id: '15680', label: 'Gravel Path', group: 'Stone', description: 'Loose pebble trail.', fallbackClass: 'bg-dim/65' },
  { id: '15721', label: 'Tan Flagstone', group: 'Stone', description: 'Warm dressed stone paving.', fallbackClass: 'bg-tint-amber/50' },
  { id: '15718', label: 'White Marble', group: 'Stone', description: 'Pale temple stone.', fallbackClass: 'bg-ink/60' },
  { id: '15644', label: 'Mountain Rock', group: 'Stone', description: 'Highland gray bedrock.', fallbackClass: 'bg-dim/75' },
  { id: '15648', label: 'Dark Slate', group: 'Stone', description: 'Volcanic or cavern rock.', fallbackClass: 'bg-well' },
  { id: '15651', label: 'Obsidian Rock', group: 'Stone', description: 'Deep black cliff stone.', fallbackClass: 'bg-canvas' },
  { id: '15641', label: 'Chalk Cliff', group: 'Stone', description: 'Pale limestone rock.', fallbackClass: 'bg-ink/50' },
  { id: '15728', label: 'Red Sandstone', group: 'Stone', description: 'Canyon mudstone.', fallbackClass: 'bg-alert/55' },
  { id: '15724', label: 'Gray Mudstone', group: 'Stone', description: 'Weathered ridge rock.', fallbackClass: 'bg-dim/60' },
  // Dungeon
  { id: '15646', label: 'Dungeon Floor', group: 'Dungeon', description: 'Walkable stone chamber floor.', fallbackClass: 'bg-dim/55' },
  { id: '15653', label: 'Dungeon Wall', group: 'Dungeon', description: 'Solid carved rock wall.', fallbackClass: 'bg-well' }
]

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

/** Builds the visual terrain catalog from a map's active tilesets (Wang terrain, custom Tiled/PNG sheet, or fallback). */
export function buildTerrainCatalog(
  tilesets: Tileset[],
  activeTilesetId?: string | null
): {
  tileset: Tileset | null
  items: TerrainCatalogTile[]
} {
  const set = (activeTilesetId ? tilesets.find((t) => t.id === activeTilesetId) : null) ?? tilesets[0] ?? null
  if (!set) return { tileset: null, items: SIMPLE_TERRAIN_CATALOG }

  // Data-driven resolver check (Wang 4-corner auto-tile sets vs plain grid sheets)
  if (resolveTilesetHandler(set)?.supportsAutoTile) {
    return {
      tileset: set,
      items: WANG_TERRAIN_CATALOG.map((item) => ({
        ...item,
        gid: Number(item.id) + set.first
      }))
    }
  }

  // Custom per-map tilesheet: expose all sliced tiles (capped only at 512 for DOM perf)
  const limit = Math.min(Math.max(set.count, 16), 512)
  const items: TerrainCatalogTile[] = []
  for (let i = 0; i < limit; i++) {
    items.push({
      id: `${set.id}_tile_${i}`,
      gid: set.first + i,
      label: `${set.name} #${i + 1}`,
      group: 'Land',
      description: `Tile GID ${set.first + i} from ${set.name}.`,
      fallbackClass: 'bg-well'
    })
  }
  return { tileset: set, items }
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
