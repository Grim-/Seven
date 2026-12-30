import { resolveMaterialTiles } from 'agent_map_gen'
import type { MapValue } from '../graphTypes'
import type { BlendTable } from '../tilesetBlend'

/** Two terrains that meet on a map with no blend in the tileset: on how many tiles, and the first of them. */
export interface UnblendedPair {
  a: string
  b: string
  at: { x: number; y: number }
  count: number
}

/** What drawing a finished map in its tileset's tiles comes to. */
export interface MapTileReport {
  /** The tile codes the map uses (Empty left out). */
  codes: number[]
  unblended: UnblendedPair[]
}

/** How a map is drawn: plain data, so a worker can be given it. */
export interface MapTileLook {
  /** Tile code → terrain name (`drawnTerrains`). */
  terrainOf: Record<number, string>
  goBetween: boolean
}

/** Works out a finished map's tile report; with no `table` (a sheet with no blend tiles) no pair is listed. */
export function mapTileReport(map: MapValue, look: MapTileLook, table: BlendTable | null): MapTileReport {
  const codes = new Set<number>()
  for (const code of map.tiles) if (code) codes.add(code)
  const pairs = new Map<string, UnblendedPair>()
  const met = table ? resolveMaterialTiles(map, { ...look, blocking: [], wangData: table }).unblended : []
  for (const m of met) {
    const [a, b] = [m.a, m.b].sort()
    const key = `${a}+${b}`
    const seen = pairs.get(key)
    if (seen) seen.count++
    else pairs.set(key, { a, b, at: { x: m.x, y: m.y }, count: 1 })
  }
  return { codes: [...codes], unblended: [...pairs.values()] }
}
