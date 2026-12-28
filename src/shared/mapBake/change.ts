import { cropMap, type GraphEnv, type MapValue } from '../graphTypes'
import { readMadeWindow, storedMadeSize } from '../mapGen/storedMap'
import type { MapData, MapLayerData } from '../maps'
import { areaFrom0, areaShared } from '../mapLayers/area'
import type { TileArea } from '../mapLayers/collision'
import { bakeTarget } from './registry'

/** An area of a map to change with a graph that changes maps. */
export interface ChangeArea {
  map: MapData
  /** The area changed, in tiles of the complete map: only what of it lies on made land is changed. */
  column: number
  row: number
  width: number
  height: number
  /** The complete map (map layer) to change, by id; left out, the map's only one. */
  into?: string
}

/** Where an area to change sits on a map: its complete map, the corner of the made land in it, and its made Map as a graph is given it. */
export interface MadeArea {
  target: MapLayerData
  column: number
  row: number
  area: MapValue
  given: NonNullable<GraphEnv['given']>
}

/** Says a map was never generated. */
const NEVER_MADE = 'was never generated, so it has no values behind its tiles to change: generate it first.'
/** Says a spot is off the land a map was generated with. */
export const NO_MADE_LAND = 'has no made land there to change.'

/** The land a complete map was last generated with, from tile 0,0 on; null when it never was. */
export function madeLand(layer: MapLayerData): TileArea | null {
  const size = storedMadeSize(layer.made)
  return size && areaFrom0(size.width, size.height)
}

/** The complete map an area to change is on, and the part of the area on its made land; what is in the way, when there is none. */
function landUnder({ map, into, column, row, width, height }: ChangeArea): { target: MapLayerData; under: TileArea } | { missing: string } {
  const target = bakeTarget(map, into)
  const land = target && madeLand(target)
  if (!land) return { missing: NEVER_MADE }
  const under = areaShared({ column, row, columns: width, rows: height }, land)
  return under ? { target, under } : { missing: NO_MADE_LAND }
}

/** Why an area has no made Map to change (to follow the map's name); null when it has one. */
export function noMadeArea(area: ChangeArea): string | null {
  const land = landUnder(area)
  return 'missing' in land ? land.missing : null
}

/** The made Map under an area of a map's complete map (`into`, else its only one); null when it has none to change (`noMadeArea`), or the area is not held. */
export function findMadeArea(input: ChangeArea): MadeArea | null {
  const land = landUnder(input)
  if ('missing' in land) return null
  const { target, under } = land
  const { column, row, columns, rows } = under
  const window = readMadeWindow(target.made, column, row, columns, rows)
  if (!window) return null
  const area = cropMap(window.made.map, column - window.column, row - window.row, columns, rows)
  return { target, column, row, area, given: { value: { kind: 'map', map: area }, key: `${target.id}:${column},${row}:${columns}x${rows}` } }
}

