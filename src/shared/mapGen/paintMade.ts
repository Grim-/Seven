import { mapGenMaterialRegistry } from '../extensions/mapGen/materials'
import { cloneMap, setCellTile } from '../graphTypes'
import { changeLayer, type MapData, type Tileset } from '../maps'
import { collisionLayersIn } from '../mapLayers/collision'
import { GID_MASK, tileLayersIn } from '../mapLayers/tileLayers'
import { tileAt } from '../mapLayers/tileGrid'
import { chunkCorner, chunkKeyAt, COLLISION_CHUNK, tileNumber, tileOf } from '../mapLayers/chunk'
import { ChunksNotHeld, layerAreas } from '../mapLayers/heldMap'
import type { SpriteAtlasMeta } from '../spriteAtlas'
import { blendTerrainOfTile, pictureBlendTable } from '../tilesetBlend'
import { madeHeldOver, readMadeWindow, writeMadeWindow } from './storedMap'
import { drawnTerrains } from './writeMap'

/** What keeping a map's made Map in step with painted ground left undone, in words, one line each. */
export type PaintMadeIssues = string[]

/** The primary terrain a tile draws (solid or Wang-blended transition), by name; null when the tile has no blend terrain. */
function tileTerrain(gid: number, tilesets: readonly Tileset[], atlasOf: (image: string) => SpriteAtlasMeta | null | undefined) {
  const set = tilesets.find((t) => gid >= t.first && gid < t.first + t.count)
  if (!set) return null
  const atlas = atlasOf(set.image)
  const table = pictureBlendTable(atlas)
  const terrain = blendTerrainOfTile(table, gid - set.first)
  return terrain < 0 ? null : { name: table.colors[terrain], atlas }
}

/** Expands `cells` by `reach` tiles so coast collars and re-blended neighbour tiles also stay in step with `StoredMap`. */
function expandedCells(cells: readonly number[], reach: number): readonly number[] {
  if (reach <= 0) return cells
  const out = new Set<number>()
  for (const cell of cells) {
    const [c, r] = tileOf(cell)
    for (let dr = -reach; dr <= reach; dr++) {
      for (let dc = -reach; dc <= reach; dc++) out.add(tileNumber(c + dc, r + dr))
    }
  }
  return [...out]
}

/**
 * The map with the made Map behind a painted ground kept in step: each painted cell's (`tileNumber`) Tile is what its new tile draws,
 * with the values its Biome needs to give it (`setCellTile`); an erased cell is Empty with no Biome. Cells left as they
 * were are listed in the issues, never guessed; ground painted past the made Map isn't part of it. A tile layer that is not a map's ground, or a map with no made Map,
 * changes nothing.
 */
export function paintMade(
  map: MapData,
  tileLayerId: string,
  cells: readonly number[],
  atlasOf: (image: string) => SpriteAtlasMeta | null | undefined,
  reach = 0
): { map: MapData; issues: PaintMadeIssues } {
  const layer = collisionLayersIn(map.layers).find((l) => tileLayersIn(l.layers)[0]?.id === tileLayerId)
  if (!layer?.made || !cells.length) return { map, issues: [] }
  const targetCells = expandedCells(cells, reach)
  const paintedSet = reach > 0 ? new Set(cells) : null
  const ground = tileLayersIn(layer.layers)[0]
  const materials = mapGenMaterialRegistry.list()
  const counts = new Map<string, number>()
  const note = (what: string, n = 1) => counts.set(what, (counts.get(what) ?? 0) + n)
  // Each chunk the painted cells are in is read and written on its own: a stroke across the map costs its chunks, never its bounds.
  const byChunk = new Map<string, number[]>()
  for (const cell of targetCells) {
    const key = chunkKeyAt(...tileOf(cell))
    ;(byChunk.get(key) ?? byChunk.set(key, []).get(key)!).push(cell)
  }
  let stored = layer.made
  for (const [key, own] of byChunk) {
    const [left, top] = chunkCorner(key)
    const window = readMadeWindow(stored, left, top, COLLISION_CHUNK, COLLISION_CHUNK)
    if (!window) {
      // Ground past what was made has no values behind it.
      if (madeHeldOver(stored, left, top, COLLISION_CHUNK, COLLISION_CHUNK)) continue
      throw new ChunksNotHeld(layerAreas(map, layer.id, { column: left, row: top, columns: COLLISION_CHUNK, rows: COLLISION_CHUNK }))
    }
    const kept = window.made
    const made = cloneMap(kept.map)
    // Which materials each terrain is drawn with, worked out once for each tileset picture, not for each cell.
    const codesByAtlas = new Map<SpriteAtlasMeta | null | undefined, Map<string, number[]>>()
    const codesOf = (terrain: { name: string; atlas: SpriteAtlasMeta | null | undefined }): readonly number[] => {
      let codes = codesByAtlas.get(terrain.atlas)
      if (!codes) {
        codes = new Map()
        for (const [code, name] of Object.entries(drawnTerrains(materials, terrain.atlas, kept.terrains))) codes.set(name, [...(codes.get(name) ?? []), Number(code)])
        codesByAtlas.set(terrain.atlas, codes)
      }
      return codes.get(terrain.name) ?? []
    }
    for (const cell of own) {
      const [column, row] = tileOf(cell)
      const x = column - window.column
      const y = row - window.row
      if (x < 0 || y < 0 || x >= made.width || y >= made.height) continue
      const i = y * made.width + x
      const gid = tileAt(ground, column, row) & GID_MASK
      if (!gid) {
        if (!paintedSet || paintedSet.has(cell)) {
          made.tiles[i] = 0
          made.biome.id[i] = 0
          made.biome.main[i] = 0
        }
        continue
      }
      const terrain = tileTerrain(gid, map.tilesets, atlasOf)
      if (!terrain) {
        if (!paintedSet || paintedSet.has(cell)) note('draw no single terrain')
        continue
      }
      const codes = codesOf(terrain)
      if (!codes.length) {
        note(`draw ${terrain.name}, which no material is drawn with`)
        continue
      }
      if (codes.includes(made.tiles[i])) continue
      if (!codes.some((code) => setCellTile(made, i, code))) note(`draw ${terrain.name}, which their Biome never gives there`)
    }
    stored = writeMadeWindow(stored, { ...window, made: { ...kept, map: made } })
  }
  const next = { ...map, layers: changeLayer(map.layers, layer.id, () => ({ ...layer, made: stored })) }
  return { map: next, issues: [...counts].map(([what, n]) => `${n} painted tile${n === 1 ? '' : 's'} ${what}: their values were left as they were`) }
}
