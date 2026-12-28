import { MapCells } from '@shared/game/cells/MapCells'
import { bakeCells } from '@shared/mapBake'
import { areaBounds } from '@shared/mapLayers/area'
import { mapSpaces, withMapCells } from '@shared/mapLayers/completeMap'
import { changeLayer, cleanMap, type MapLayer, type MapLayerData } from '@shared/maps'
import { formHas, type ShapeForm } from '@shared/shapes'
import { readCellLayer } from '../../maps/chunkCells'
import { wholeMapRead, withLayersWhole, type ChunkedMapRead } from '../../maps/chunkFiles'
import { isFlatMap } from '../../maps/flatMap'
import { terrainSource } from '../../maps/terrainSource'
import { report } from '../../util/report'
import { templateHashes } from '../../worlds/mapTemplate'
import { convertCollisionTypes } from './collisionTypes'
import { isNode, type Node } from './pieceLists'
import { releasedBaseline } from './releasedBaseline'
import { groundLayerId, layeredMap } from './releasedMaps'
import { hasRegions, regionCells } from './releasedRegions'
import { layeredStand, type LayerOfMap } from './releasedSpots'
import { convertLinks } from './releasedTriggers'

/**
 * One map of a world as a released version kept it: a row naming the map, with what the world put on it (triggers, drawn
 * places and regions, arrivals), its own copy flat inside the row or none at all. Now the world has its own copy of the
 * map, holding all of that, and the row only what is about the world's use of it. Nothing here reads or writes a store.
 */

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const nodes = (v: unknown): Node[] => (Array.isArray(v) ? v.filter(isNode) : [])
const node = (v: unknown): Node => (isNode(v) ? v : {})

/** What a released world's map row kept that is now on the map itself. */
const MOVED = ['shapes', 'regionShapes', 'regionSeeds', 'spawns', 'triggers', 'instance'] as const

/** A row a released version wrote: its copy is flat, or (`hasCopy` false: none is kept elsewhere) it has none and keeps on the row what is now on the copy. */
export function isReleasedRow(row: Node, hasCopy: boolean): boolean {
  return isFlatMap(row.instance) || (row.instance === undefined && !hasCopy && MOVED.some((key) => key in row))
}

/** A row that has no copy but the regions drawn on it, which its map needs cells to hold. */
export const needsCells = (row: Node): boolean => !isFlatMap(row.instance) && hasRegions(row)

export interface ReleasedRow {
  row: Node
  map: string
  /** The world's place and region records, by key. */
  places: Node
  regions: Node
  layerOf: LayerOfMap
}

export interface MadeRow {
  row: Node
  /** The world's own copy of the map. */
  read: ChunkedMapRead
  boards: Node[]
  /** What the copy has to hold, as it was stored. */
  before: Node
}

/** The world's `shapes` drawn on its copy: a place that has no entrance, and still is one. */
function drawnPlaces({ row, places }: ReleasedRow, on: Node): Node {
  const entrances = node(row.entrances)
  return { ...on, ...Object.fromEntries(Object.entries(node(row.shapes)).filter(([key]) => !(key in on) && !(key in entrances) && key in places)) }
}

/** Where people arrive at each place, as named spawn points of the map. */
function arrivals({ row, places }: ReleasedRow): Node[] {
  const entrances = node(row.entrances)
  return Object.entries(node(row.spawns)).flatMap(([key, at]) => (isNode(at) && !(key in entrances) ? [{ id: key, label: text(node(places[key]).Name) || key, at }] : []))
}

/** A map with cells to hold the regions 1.2.0 drew on it; itself when it has some, null when it has no ground to make them from. */
export async function withCells(read: ChunkedMapRead): Promise<ChunkedMapRead | null> {
  const layer = mapSpaces(read.outline)[0]?.id
  if (!layer) return null
  if (read.layers[layer]?.cells !== undefined) return read
  const whole = withLayersWhole(read, new Set(Object.keys(read.layers)))
  try {
    return wholeMapRead(withMapCells(whole, layer, await bakeCells(whole, layer, terrainSource())))
  } catch (err) {
    report('warning', 'conversions', `The regions drawn on ${read.outline.name} could not be kept: ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
}

/** A row whose copy is flat, the world's own: its copy layered, what the world changed kept apart from its blueprint. */
function fromCopy(released: ReleasedRow, flat: Node): MadeRow {
  const { row, map, layerOf } = released
  const triggers = row.triggers ?? flat.triggers
  const shapes = drawnPlaces(released, node(flat.shapes))
  const made = layeredMap(flat, map, { layerOf, triggers, shapes, cellRegions: row.cellRegions })
  const ground = groundLayerId(map)
  const spots = arrivals(released)
  const outline = { ...made.map, layers: nodes(made.map.layers).map((l) => (l.id === ground && spots.length ? { ...l, spawnPoints: spots } : l)) }
  const read = wholeMapRead(cleanMap(outline, map))
  const old = row.templateHashes
  const templates = isNode(old) ? { templateHashes: releasedBaseline(old as Record<string, string>, flat, triggers, read) } : {}
  return { row: { ...row, ...templates, cellRegions: made.cellRegions }, read, boards: made.boards, before: { ...flat, shapes, triggers } }
}

/** A row that only pointed at its map (`source`, as it is stored now): the world gets its own copy of it, with the triggers, places and arrivals it had on the row. */
function fromBlueprint(released: ReleasedRow, source: ChunkedMapRead): MadeRow {
  const { row, map, layerOf } = released
  const ground = mapSpaces(source.outline)[0]
  if (!ground) throw new Error('the map it is made from could not be brought up to date.')
  const whole = withLayersWhole(source, new Set(Object.keys(source.layers))) as unknown as Node
  const spots = arrivals(released)
  // Only what the row held goes through the converter; the map itself already did.
  const held = layeredMap({ id: map, name: map, size: { w: 1, h: 1 }, tile: { w: 1, h: 1 }, layers: [], triggers: row.triggers }, map, { layerOf })
  const placed = nodes(held.map.layers)[0]
  const shapes = isNode(row.shapes) ? row.shapes : node(ground.shapes)
  const triggers = row.triggers === undefined ? (ground.triggers ?? []) : placed.triggers
  const own = (l: MapLayer) => ({ ...l, shapes, triggers, ...(spots.length ? { spawnPoints: spots } : {}) }) as unknown as MapLayer
  const outline = cleanMap({ ...source.outline, id: map, layers: changeLayer(source.outline.layers, ground.id, own) }, map)
  const spaces = nodes(whole.layers).map((l) => (l.id === ground.id ? { ...l, shapes, triggers: row.triggers ?? ground.triggers } : l))
  return { row: { ...row, templateHashes: templateHashes(source) }, read: { ...source, outline }, boards: held.boards, before: { ...whole, layers: spaces } }
}

/** The rest of a row: its regions on cells, its doors naming the map layer they lead to, its links, and nothing that moved onto the map. */
function finished({ row, read }: MadeRow, { map, places, regions, layerOf }: ReleasedRow): Node {
  const { ...next } = row
  // Once cells had owners, those were what the world went by: old outlines only count where none were.
  if (hasRegions(row) && !Object.keys(node(row.cellRegions)).length) {
    const ground = mapSpaces(read.outline)[0]
    // Cells fill whole chunks; the map ended at its edge, and so did its regions.
    const within: ShapeForm = { kind: 'box', ...areaBounds(ground.area, read.outline.tile) }
    const cells = MapCells.from((readCellLayer(read, ground.id) as MapLayerData | null)?.cells ?? null).all()
    next.cellRegions = regionCells(row, cells.filter((c) => formHas(within, c.site)), regions, places)
  }
  for (const key of MOVED) delete next[key]
  const entrances = Object.fromEntries(
    Object.entries(node(row.entrances)).map(([place, entry]) => [
      place,
      isNode(entry) ? { ...entry, doors: nodes(entry.doors).map((d) => ({ ...d, destinationLayer: text(d.destinationLayer) || layerOf(text(d.destination)) })) } : entry
    ])
  )
  const stand = layeredStand(row.stand, layerOf(map)).value
  return convertCollisionTypes({ ...next, template: map, ...(row.entrances === undefined ? {} : { entrances }), stand: stand ?? {}, ...(row.links === undefined ? {} : { links: convertLinks(row.links) }) }).value as Node
}

/** A released row as it is stored now, with the world's copy of its map; null when it has none and its map (`source`) is gone. */
export function convertRow(released: ReleasedRow, source: ChunkedMapRead | null): MadeRow | null {
  const flat = released.row.instance
  const made = isFlatMap(flat) ? fromCopy(released, flat) : source && fromBlueprint(released, source)
  return made && { ...made, row: finished(made, released) }
}
