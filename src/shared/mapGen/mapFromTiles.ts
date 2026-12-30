import { mapGenBiomeRegistry, mapGenMaterialRegistry, materialOfCode } from '../extensions/mapGen/materials'
import { blankMap, cropMap, pasteMap, setCellTile, type GridArea, type MapValue } from '../graphTypes'
import type { Tileset } from '../maps'
import { GID_MASK } from '../mapLayers/tileLayers'
import type { SpriteAtlasMeta } from '../spriteAtlas'
import { pictureBlendTable } from '../tilesetBlend'
import type { MadeWindow } from './storedMap'
import { drawnTerrains } from './writeMap'

/** Builds a fast `gid -> materialCode` lookup across `tilesets` (covers both solid and Wang blend tiles). */
function gidToMaterialLookup(
  tilesets: readonly Tileset[],
  atlasOf: (image: string) => SpriteAtlasMeta | null | undefined,
  terrains?: Record<string, string>
): (gid: number) => number {
  const materials = mapGenMaterialRegistry.list()
  const entries = [...tilesets]
    .sort((a, b) => b.first - a.first)
    .map((ts) => {
      const atlas = atlasOf(ts.image)
      const table = pictureBlendTable(atlas)
      const terrainOfCode = drawnTerrains(materials, atlas, terrains)
      const codeByTerrain = new Map<string, number>()
      for (const [codeStr, name] of Object.entries(terrainOfCode)) {
        const code = Number(codeStr)
        if (!codeByTerrain.has(name) || code < codeByTerrain.get(name)!) codeByTerrain.set(name, code)
      }
      const codeByIndex = new Int32Array(Math.max(0, ts.count))
      // 1. Solid tiles map directly to their terrain's material code.
      for (const [tStr, tileIndices] of Object.entries(table.solid)) {
        const name = table.colors[Number(tStr)]
        const code = name ? (codeByTerrain.get(name) ?? 0) : 0
        if (!code) continue
        for (const idx of tileIndices) {
          if (idx >= 0 && idx < codeByIndex.length) codeByIndex[idx] = code
        }
      }
      // 2. Blend / transition tiles map to their dominant corner terrain so coastlines/edges stay contiguous.
      for (const [cornerKey, tileIndices] of Object.entries(table.byCorners)) {
        const corners = cornerKey
          .split(',')
          .map(Number)
          .filter((c) => Number.isInteger(c) && c >= 0)
        if (!corners.length) continue
        const counts = new Map<number, number>()
        let best = corners[0]
        let bestCount = 0
        for (const c of corners) {
          const n = (counts.get(c) ?? 0) + 1
          counts.set(c, n)
          if (n > bestCount) {
            bestCount = n
            best = c
          }
        }
        const name = table.colors[best]
        const code = name ? (codeByTerrain.get(name) ?? 0) : 0
        if (!code) continue
        for (const idx of tileIndices) {
          if (idx >= 0 && idx < codeByIndex.length && codeByIndex[idx] === 0) codeByIndex[idx] = code
        }
      }
      return { first: ts.first, count: ts.count, codeByIndex }
    })

  return (rawGid: number) => {
    const id = rawGid & GID_MASK
    if (!id) return 0
    for (const ts of entries) {
      if (id >= ts.first && id < ts.first + ts.count) return ts.codeByIndex[id - ts.first] ?? 0
    }
    return 0
  }
}

/**
 * Synthesizes a valid `MapValue` (`tiles`, `biome`, `elevation`, `temperature`, `moisture`, `coast`) directly from a
 * map layer's rendered ground tiles over `area`, so map mutators can run across stamped, expanded, negative-chunk,
 * painted, or imported chunks that have no stored `made` data.
 */
export function mapValueFromGroundTiles(
  area: GridArea,
  tileAtCell: (column: number, row: number) => number,
  tilesets: readonly Tileset[],
  atlasOf: (image: string) => SpriteAtlasMeta | null | undefined,
  terrains?: Record<string, string>,
  seed = 1
): MapValue {
  const { column, row, columns: width, rows: height } = area
  const map = blankMap(width, height, seed)
  const size = width * height
  map.channels.elevation = new Float32Array(size).fill(0.55)
  map.channels.temperature = new Float32Array(size).fill(0.55)
  map.channels.moisture = new Float32Array(size).fill(0.5)
  map.categories.coast = new Int32Array(size)

  const codeOfGid = gidToMaterialLookup(tilesets, atlasOf, terrains)
  const biomes = mapGenBiomeRegistry.list()
  const preferred = biomes.find((b) => b.id === 'temperate') ?? biomes[0] ?? null
  const orderedBiomes = preferred ? [preferred, ...biomes.filter((b) => b.code !== preferred.code)] : biomes
  /** Cache which biome code can synthesize each material code so we never re-scan biomes per tile. */
  const biomeForCode = new Map<number, number>()

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const code = codeOfGid(tileAtCell(column + x, row + y))
      if (!code) continue
      const cachedBiome = biomeForCode.get(code)
      if (cachedBiome !== undefined) {
        if (cachedBiome > 0) {
          map.biome.id[i] = cachedBiome
          map.biome.main[i] = code
          if (setCellTile(map, i, code)) continue
        }
        map.biome.id[i] = 0
        map.biome.main[i] = code
        map.tiles[i] = code
        map.channels.elevation[i] = materialOfCode(code)?.tags.includes('liquid') ? 0.25 : 0.6
        continue
      }
      let matched = 0
      for (const b of orderedBiomes) {
        map.biome.id[i] = b.code
        map.biome.main[i] = code
        if (setCellTile(map, i, code)) {
          matched = b.code
          break
        }
      }
      biomeForCode.set(code, matched)
      if (!matched) {
        map.biome.id[i] = 0
        map.biome.main[i] = code
        map.tiles[i] = code
        map.channels.elevation[i] = materialOfCode(code)?.tags.includes('liquid') ? 0.25 : 0.6
      }
    }
  }
  return map
}

/**
 * Reads `area` from a stored `MadeWindow` when it fully covers `area`; otherwise synthesizes `area` from real ground
 * tiles and overlays any overlapping `MadeWindow` chunks on top so generated chunks keep their exact channels while
 * stamped, expanded, negative-chunk, and painted areas remain fully mutable.
 */
export function readOrSynthesizeMapWindow(
  area: GridArea,
  madeWindow: MadeWindow | null,
  tileAtCell: (column: number, row: number) => number,
  tilesets: readonly Tileset[],
  atlasOf: (image: string) => SpriteAtlasMeta | null | undefined,
  terrains?: Record<string, string>,
  seed = 1
): MapValue {
  if (
    madeWindow &&
    area.column >= madeWindow.column &&
    area.row >= madeWindow.row &&
    area.column + area.columns <= madeWindow.column + madeWindow.made.map.width &&
    area.row + area.rows <= madeWindow.row + madeWindow.made.map.height
  ) {
    return cropMap(madeWindow.made.map, area.column - madeWindow.column, area.row - madeWindow.row, area.columns, area.rows)
  }
  const base = mapValueFromGroundTiles(area, tileAtCell, tilesets, atlasOf, terrains ?? madeWindow?.made.terrains, seed)
  if (!madeWindow) return base
  return pasteMap(
    base,
    madeWindow.made.map,
    madeWindow.column - area.column,
    madeWindow.row - area.row,
    (i) => madeWindow.made.map.tiles[i] !== 0
  )
}
