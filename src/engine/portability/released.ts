import { cleanMap } from '@shared/maps'
import type { PortableEntryRecord } from '@shared/portability'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY } from '@shared/world'
import { isNode, type Node } from '../conversions/trees/pieceLists'
import { groundLayerId, layeredMap } from '../conversions/trees/releasedMaps'
import { convertRow, isReleasedRow, needsCells, withCells } from '../conversions/trees/releasedRows'
import { layeredSpots, type LayerOfMap } from '../conversions/trees/releasedSpots'
import { wholeMapRead, withLayersWhole, type ChunkedMapRead } from '../maps/chunkFiles'
import { isFlatMap } from '../maps/flatMap'
import { maps } from '../maps/store'

/**
 * What a released version exported, as today's exports carry it: flat maps laid out as maps are now, each world with its
 * own copy of them, and every position naming its map layer. The same converters bring stored data up to date.
 */

const nodes = (v: unknown): Node[] => (Array.isArray(v) ? v.filter(isNode) : [])
const node = (v: unknown): Node => (isNode(v) ? v : {})
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

const oldRows = (value: Node): Node[] => (Array.isArray(value.maps) ? [] : nodes(value.mapUses).filter((row) => isReleasedRow(row, false)))

async function convertWorld(value: Node, layerOf: LayerOfMap, blueprint: (map: string) => ChunkedMapRead | null): Promise<Node> {
  const old = new Set(oldRows(value))
  const entities = node(value.entities)
  const boards: Node[] = []
  const mapUses: unknown[] = []
  for (const row of nodes(value.mapUses)) {
    const map = text(row.map)
    const source = old.has(row) && !isFlatMap(row.instance) ? blueprint(map) : null
    const made = old.has(row)
      ? convertRow({ row, map, layerOf, places: node(entities[PLACE_TYPE_KEY]), regions: node(entities[REGION_TYPE_KEY]) }, source && needsCells(row) ? ((await withCells(source)) ?? source) : source)
      : { row, boards: [], read: null }
    // A map the world listed but the export has none of was already gone when it was made.
    if (!made) continue
    boards.push(...made.boards)
    mapUses.push(made.read ? { ...made.row, instance: withLayersWhole(made.read, new Set(Object.keys(made.read.layers))) } : made.row)
  }
  return { ...value, mapUses, storyboards: [...nodes(value.storyboards), ...boards] }
}

/** A bundle's entries in the same order, those a released version wrote brought up to date. A map carries the Storyboards its triggers run beside it, as `storyboards`. */
export async function fromReleased(entries: PortableEntryRecord[]): Promise<PortableEntryRecord[]> {
  const layerOf: LayerOfMap = groundLayerId
  const converted = new Map<string, ChunkedMapRead>()
  const withMaps = entries.map((entry) => {
    if (!isFlatMap(entry.value)) return entry
    const made = layeredMap(entry.value, text(entry.value.id) || entry.id, { layerOf })
    converted.set(entry.id, wholeMapRead(cleanMap(made.map, entry.id)))
    return { ...entry, value: { ...made.map, storyboards: made.boards } }
  })
  const blueprint = (map: string): ChunkedMapRead | null => converted.get(map) ?? (maps.meta(map) ? maps.read(map) : null)
  return Promise.all(
    withMaps.map(async (entry) => {
      const value = isNode(entry.value) && oldRows(entry.value).length ? await convertWorld(entry.value, layerOf, blueprint) : entry.value
      const spots = layeredSpots(value, layerOf)
      return spots.count || value !== entry.value ? { ...entry, value: spots.value } : entry
    })
  )
}
