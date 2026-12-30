import type { GraphEnv, MapValue } from '../graphTypes'
import { readOrSynthesizeMapWindow } from '../mapGen/mapFromTiles'
import { madeHeldOver, readMadeWindow, storedMadeSize } from '../mapGen/storedMap'
import type { MapData, MapLayerData } from '../maps'
import { areaFrom0, areaShared } from '../mapLayers/area'
import { chunkCorner, chunkKeysOver } from '../mapLayers/chunk'
import type { TileArea } from '../mapLayers/collision'
import { tileAt } from '../mapLayers/tileGrid'
import { tileLayersIn } from '../mapLayers/tileLayers'
import type { SpriteAtlasMeta } from '../spriteAtlas'
import { bakeTarget } from './registry'

/** An area of a map to change with a graph that changes maps. */
export interface ChangeArea {
  map: MapData
  /** The area changed, in tiles of the complete map: only what of it lies on the map's land is changed. */
  column: number
  row: number
  width: number
  height: number
  /** The complete map (map layer) to change, by id; left out, the map's only one. */
  into?: string
}

/** What reading the land under an area needs of a map held a chunk at a time. */
export interface LandReader {
  /** A tileset picture's data: what tells which material a tile no recipe made is. */
  atlas(image: string): SpriteAtlasMeta | null | undefined
  /** Whether a layer's tile (its own column and row) can be read now. */
  holdsTile(layer: string, column: number, row: number): boolean
}

/** The land under an area to change: its complete map, the corner of that land in it, and the land as a graph is given it. */
export interface LandUnder {
  target: MapLayerData
  column: number
  row: number
  area: MapValue
  given: NonNullable<GraphEnv['given']>
}

/** Says a spot is off a map's land. */
export const NO_LAND = 'has no land there to change.'

/** The land a complete map was last generated with, from tile 0,0 on; null when it never was. */
export function madeLand(layer: MapLayerData): TileArea | null {
  const size = storedMadeSize(layer.made)
  return size && areaFrom0(size.width, size.height)
}

/** The complete map an area to change is on, and the part of the area on its land (generated, stamped or painted); null when none is. */
function landShared({ map, into, column, row, width, height }: ChangeArea): { target: MapLayerData; under: TileArea } | null {
  const target = bakeTarget(map, into)
  const under = target && areaShared({ column, row, columns: width, rows: height }, target.area)
  return target && under ? { target, under } : null
}

/** Why an area has no land to change (to follow the map's name); null when it has some. */
export const noLandUnder = (area: ChangeArea): string | null => (landShared(area) ? null : NO_LAND)

/**
 * The land under an area of a map's complete map (`into`, else its only one), as a change is given it when applied: the
 * values its recipe made where it has them, else worked out from its tiles. Null when there is none (`noLandUnder`), or
 * some of it is not held.
 */
export function findLandUnder(input: ChangeArea, reader: LandReader): LandUnder | null {
  const land = landShared(input)
  if (!land) return null
  const { target, under } = land
  const { column, row, columns, rows } = under
  const ground = tileLayersIn(target.layers)[0]
  if (ground && !chunkKeysOver(under).every((key) => reader.holdsTile(ground.id, ...chunkCorner(key)))) return null
  if (target.made && !madeHeldOver(target.made, column, row, columns, rows)) return null
  const made = readMadeWindow(target.made, column, row, columns, rows)
  const area = readOrSynthesizeMapWindow(under, made, (c, r) => (ground ? tileAt(ground, c, r) : 0), input.map.tilesets, (image) => reader.atlas(image))
  return { target, column, row, area, given: { value: { kind: 'map', map: area }, key: `${target.id}:${column},${row}:${columns}x${rows}` } }
}
