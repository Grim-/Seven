import { materialOfCode } from '../extensions/mapGen/materials'
import { groundChunks, type TerrainSource } from '../game/mapTerrain'
import { chunkAt } from '../game/cells/chunks'
import type { Point } from '../shapes'
import type { MapGraphResult } from '../mapGen/nodes/result'
import { groundTilesIn } from '../mapGen/writeMap'
import { cropMap, pasteMap, type GridArea, type MapValue } from '../graphTypes'
import { madeHeldOver, readMadeWindow, writeMadeWindow, type MadeWindow, type StoredMap } from '../mapGen/storedMap'
import { readOrSynthesizeMapWindow } from '../mapGen/mapFromTiles'
import { changeLayer, type MapData, type MapLayerData, type Tileset } from '../maps'
import { COLLISION_GRID } from '../mapLayers/storedChunks'
import { mapLayerType } from '../mapLayers/registry'
import { areaHolds } from '../mapLayers/area'
import { chunkKeysOver } from '../mapLayers/chunk'
import { completeMapOf, grownLayer, mapSpace, withMapCells } from '../mapLayers/completeMap'
import { tileLayersIn } from '../mapLayers/tileLayers'
import { tileAt, TileWriter } from '../mapLayers/tileGrid'
import { ChunksNotHeld, layerAreas } from '../mapLayers/heldMap'
import { bakeCells } from './bake'
import { bakeTarget } from './registry'

/** What placing a generator's result into a map is given. */
export interface PlaceInput {
  map: MapData
  /** The result placed: all of one, or part of a bigger one (`origin`). */
  generated: MapGraphResult
  /** Where `generated`'s top-left cell lies in the whole result it is part of: its tiles are drawn as over the whole. Left out, it is the whole. */
  origin?: { column: number; row: number }
  /** The cells of `generated` that go in; left out, all of it. */
  drawn?: GridArea
  /** The tile of the target map `generated`'s top-left cell goes on. */
  column: number
  row: number
  /** The complete map (map layer) to place into, by id; left out, the map's only one. */
  into?: string
  tileset?: Tileset
  terrain: TerrainSource
  /**
   * Whether the result is the complete map's made Map changed (a graph that changes maps): its tiles go in only where
   * its material differs from the made Map's there, and its values over all of it. Left out, its tiles and values go in
   * on every cell with a material (Empty tiles leave what is underneath).
   */
  changing?: boolean
  /**
   * When stamping onto an existing map, skip liquid/water cells from the stamp and resolve Wangset transitions against
   * the composited underlying map so new islands blend seamlessly into existing water without flat seams.
   */
  ignoreWater?: boolean
  /** The chunks of the complete map `map` holds (a draft over part of it); left out, all of them. */
  held?: readonly string[]
  /** Chunks something was already taken out of: their cells are made again even where the result changes no tile. */
  cut?: readonly string[]
}

/**
 * Places a generator's result into a complete map, which grows to hold it, keeping the rest (it adds no landmarks). Its tiles and
 * collision go in where it has a material (or, `changing`, where it changed one), and its values into the map's made Map
 * (when it keeps one). Cells are remade only in the chunks where a tile changed; every other cell keeps its id.
 */
export async function placeGenerated(input: PlaceInput): Promise<MapData> {
  const { map, generated, tileset, terrain } = input
  const found = bakeTarget(map, input.into)
  if (!found) throw new Error(`${map.name} has no map to place into.`)
  const drawn = input.drawn ?? { column: 0, row: 0, columns: generated.map.width, rows: generated.map.height }
  const column = input.column + drawn.column
  const row = input.row + drawn.row
  const { columns: width, rows: height } = drawn
  // A change is to land already there; anything else goes in whole, wherever it is put.
  const target = input.changing ? found : grownLayer(found, { column, row, columns: width, rows: height })
  const ground = tileLayersIn(target.layers)[0]
  if (!ground) throw new Error(`${target.name} has no ground tiles to place into.`)
  const codes = cropMap(generated.map, drawn.column, drawn.row, width, height)
  const kept = target.made ? madeUnder(map, target, target.made, column, row, width, height, input.held) : null
  const isLiquid = (code: number) => Boolean(code > 0 && materialOfCode(code)?.tags.includes('liquid'))
  const stampWhere = (i: number) => codes.tiles[i] !== 0 && (!input.ignoreWater || !isLiquid(codes.tiles[i]))
  const valuesWhere = input.changing ? () => true : stampWhere
  const atlas = tileset ? terrain.atlas(tileset.image) : undefined

  // For mutators (`changing`), synthesize any cells outside `target.made` from real ground tiles so every chunk
  // (stamped, expanded, negative-chunk, or painted) compares and blends cleanly without overflowing `kept`.
  const beforeMap = input.changing
    ? readOrSynthesizeMapWindow(
        { column, row, columns: width, rows: height },
        kept,
        (c, r) => tileAt(ground, c, r),
        map.tilesets,
        (img) => terrain.atlas(img),
        generated.terrains
      )
    : null
  const keptCode = (i: number) => (beforeMap ? beforeMap.tiles[i] : 0)

  // When stamping with `ignoreWater` onto an existing made map, composite the non-liquid stamp cells onto the existing
  // made map first so Wangset transitions blend seamlessly into the existing water/land with zero rectangular seams.
  const keptCoversDrawn = Boolean(
    kept &&
      column >= kept.column &&
      row >= kept.row &&
      column + width <= kept.column + kept.made.map.width &&
      row + height <= kept.row + kept.made.map.height
  )
  const blended =
    input.ignoreWater && !input.changing && keptCoversDrawn && kept
      ? pasteMap(kept.made.map, codes, column - kept.column, row - kept.row, stampWhere)
      : null
  const gids = blended
    ? groundTilesIn(
        { map: blended, terrains: { ...kept!.made.terrains, ...generated.terrains }, goBetween: generated.goBetween },
        atlas,
        { column: kept!.column, row: kept!.row }
      )({ column: column - kept!.column, row: row - kept!.row, columns: width, rows: height }).groundTiles
    : groundTilesIn(generated, atlas, input.origin)(drawn).groundTiles
  const oldGids =
    input.changing && beforeMap
      ? groundTilesIn(
          { map: beforeMap, terrains: { ...(kept?.made.terrains ?? {}), ...generated.terrains }, goBetween: generated.goBetween },
          atlas,
          // Counted from the result's corner as the new tiles are, so a cell that didn't change picks the same tile in both.
          { column: (input.origin?.column ?? 0) + drawn.column, row: (input.origin?.row ?? 0) + drawn.row }
        )({ column: 0, row: 0, columns: width, rows: height }).groundTiles
      : blended && kept
        ? groundTilesIn({ map: kept.made.map, terrains: kept.made.terrains, goBetween: generated.goBetween }, atlas, { column: kept.column, row: kept.row })({
            column: column - kept.column,
            row: row - kept.row,
            columns: width,
            rows: height
          }).groundTiles
        : null
  const tilesWhere = input.changing
    ? (i: number) => codes.tiles[i] !== keptCode(i) || (oldGids !== null && gids[i] !== oldGids[i])
    : blended
      ? (i: number) => stampWhere(i) || (oldGids !== null && gids[i] !== oldGids[i])
      : stampWhere
  const writer = new TileWriter(ground, target.area)
  // Collision is painted through the complete map's collision grid, in the chunks the result covers alone.
  const stored = mapLayerType(target).stored
  if (!stored) throw new Error(`${target.name} keeps no collision to place into.`)
  const record = target as unknown as Record<string, unknown>
  const paint = stored.grids(record)[COLLISION_GRID]
  const types = [...target.collision.types]
  const typeNumber = (type: string) => (type ? (types.includes(type) ? types.indexOf(type) : types.push(type) - 1) + 1 : 0)
  const changed: Point[] = []
  const painted = paint.edit(chunkKeysOver({ column, row, columns: width, rows: height }, target.area), (cells) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const c = column + x
        const r = row + y
        if (!tilesWhere(y * width + x) || !areaHolds(target.area, c, r)) continue
        if (writer.set(c, r, gids[y * width + x])) changed.push({ x: (c + 0.5) * map.tile.w, y: (r + 0.5) * map.tile.h })
        cells.set(c, r, typeNumber(materialOfCode(codes.tiles[y * width + x])?.collision ?? ''))
      }
    }
  })
  const withPaint = stored.withGrids({ ...record, collision: { ...target.collision, types } }, { [COLLISION_GRID]: painted }) as unknown as MapLayerData
  const next: MapLayerData = {
    ...withPaint,
    layers: changeLayer(target.layers, ground.id, () => writer.done(ground)),
    ...(target.made && kept ? { made: writeMadeWindow(target.made, withValues(kept, generated, codes, column, row, valuesWhere)) } : {})
  }
  const placed: MapData = {
    ...map,
    layers: changeLayer(map.layers, target.id, () => next),
    tilesets: tileset && !map.tilesets.some((t) => t.id === tileset.id) ? [...map.tilesets, tileset] : map.tilesets
  }
  const cells = target.cells
  // A complete map with no cells yet gets those of the chunks held.
  const only = cells ? [...new Set([...changed.map((p) => chunkAt(cells.parameters, p)), ...(input.cut ?? [])])] : (input.held ?? null)
  return withCellsRemade(placed, target.id, terrain, only)
}

/**
 * The map with chunks `only` (null: all) of a complete map's cells made again from its tiles there; every other cell
 * keeps its id and whatever is on it. A chunk with no tiles left has no cells.
 */
export async function withCellsRemade(map: MapData, layerId: string, terrain: TerrainSource, only: readonly string[] | null): Promise<MapData> {
  if (!only) return withMapCells(map, layerId, await bakeCells(map, layerId, terrain))
  const { cells, layers } = completeMapOf(map, layerId)
  const tiles = new Map(tileLayersIn(layers).map((l) => [l.id, Object.keys(l.chunks)]))
  const ground = new Set(groundChunks(mapSpace(map, layerId), (id) => tiles.get(id) ?? []))
  const bare = new Set(only.filter((key) => !ground.has(key)))
  const left = cells && { ...cells, chunks: Object.fromEntries(Object.entries(cells.chunks).filter(([key]) => !bare.has(key))) }
  const from = withMapCells(map, layerId, left)
  const remade = only.filter((key) => ground.has(key))
  return remade.length ? withMapCells(from, layerId, await bakeCells(from, layerId, terrain, remade)) : from
}

/**
 * The complete map's made Map under an area, read in the chunks the area covers alone; null when every one of them
 * is held but none holds it. Throws `ChunksNotHeld` when one of those isn't held.
 */
function madeUnder(map: MapData, target: MapLayerData, made: StoredMap, column: number, row: number, width: number, height: number, held?: readonly string[]): MadeWindow | null {
  const window = readMadeWindow(made, column, row, width, height)
  if (window) return window
  if (held || madeHeldOver(made, column, row, width, height)) return null
  throw new ChunksNotHeld(layerAreas(map, target.id, { column, row, columns: width, rows: height }))
}

/** A part of the made Map with the result's values (`codes`: its cells placed, at column, row) written in where `where` holds. */
function withValues(kept: MadeWindow, generated: MapGraphResult, codes: MapValue, column: number, row: number, where: (i: number) => boolean): MadeWindow {
  const values = pasteMap(kept.made.map, codes, column - kept.column, row - kept.row, where)
  return { ...kept, made: { ...kept.made, terrains: { ...kept.made.terrains, ...generated.terrains }, map: values } }
}
