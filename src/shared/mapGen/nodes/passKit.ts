import { rederiveTiles, type GraphInputSpec, type GraphNodeIO, type MapValue } from '@shared/graphTypes'
import { MAP_TYPE, gridIn } from './io'

/** What the map passes (Coast, Corridors, Elevation, Flood, Carve Path) share. */

/** A changed Map as a result, its biome-derived tiles worked out again. */
export const mapOut = (map: MapValue) => ({ kind: 'map' as const, map: rederiveTiles(map) })

/** A Map input the node cannot run without. */
export const requiredMap = (id: string, label: string, hint: string): GraphInputSpec => ({ id, label, hint, type: MAP_TYPE })

/** A channel of the wired Map, or a wired Float standing in for it. */
export const channelOr = (io: GraphNodeIO, port: string, map: MapValue | null, channel: string, width: number, height: number) =>
  gridIn(io, port, width, height) ?? map?.channels[channel] ?? null

export const FIELD = { type: 'float', rank: 'field' } as const
