import { rederiveTiles, type MapInputSpec, type GraphNodeIO, type MapValue } from '@shared/graphTypes'
import { primaryMaskField } from 'agent_map_gen'
import { gridIn } from './io'
import { MapPort } from './ports'

/** What the map passes (Coast, Corridors, Elevation, Flood, Carve Path) share. */

/** A changed Map as a result, its biome-derived tiles worked out again. */
export const mapOut = (map: MapValue) => ({ kind: 'map' as const, map: rederiveTiles(map) })

/** A Map input the node cannot run without. */
export const requiredMap = (id: string, label: string, hint: string): MapInputSpec => new MapPort(id, label, { hint })

/** A channel of the wired Map, or a wired Float standing in for it. */
export const channelOr = (io: GraphNodeIO, port: string, map: MapValue | null, channel: string, width: number, height: number) =>
  gridIn(io, port, width, height) ?? map?.channels[channel] ?? null

/**
 * The wired Float, else the shape the map stands for: its main channel (`primary`), whatever the map calls
 * it (`land`, `floor`, `mask`…), so a pass reads the same shape from a land map, a dungeon or a stamped mask.
 */
export const shapeOr = (io: GraphNodeIO, port: string, map: MapValue | null, width: number, height: number) =>
  gridIn(io, port, width, height) ?? mapShape(map)

/** The shape a map stands for: its main channel (`primary`), else its mask / land / floor channel. */
export const mapShape = (map: MapValue | null): Float32Array | null => {
  const name = map ? primaryMaskField(map) : null
  return map && name ? (map.channels[name] ?? null) : null
}
