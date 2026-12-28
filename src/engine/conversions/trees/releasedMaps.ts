import { findMapLayerType } from '@shared/mapLayers'
import { areaFrom0 } from '@shared/mapLayers/area'
import { cleanForm, cleanShapes } from '@shared/maps'
import { inChunkedForm } from '../../maps/chunkFiles'
import { isMapLayer, storedLayersIn } from '../../maps/flatMap'
import { convertCollisionTypes } from './collisionTypes'
import { convertConditionGroups } from './conditionGroups'
import { convertPlayText, hasPlayText } from './inlinePlay'
import { convertMapCells } from './mapCells'
import { convertMergedPieces } from './mergedPieces'
import { convertObjectLayers } from './objectBoards'
import { isNode, type Node } from './pieceLists'
import { layeredSpots, type LayerOfMap } from './releasedSpots'
import { convertTriggers } from './releasedTriggers'
import { convertRunStoryboard } from './runStoryboard'

/**
 * Maps as released versions stored them: one flat map with a size, its tiles, objects, zones, triggers and spawners all
 * its own. Everything they held is now in one map layer the map's size, at 0,0, so nothing moves.
 */

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const nodes = (v: unknown): Node[] => (Array.isArray(v) ? v.filter(isNode) : [])

/** The map layer everything on a flat map goes into: always the same id, so a world's copy and its blueprint agree, and so does every position on it. */
export const groundLayerId = (map: string): string => `${map}-ground`

export interface MapConverted {
  map: Node
  boards: Node[]
  /** Which cells each cell cut along a chunk line became: whatever was on it goes onto each. */
  cellRegions: Record<string, string>
  lost: string[]
}

export interface MapContext {
  layerOf: LayerOfMap
  /** What a world put on its own copy, in place of what the map has. */
  triggers?: unknown
  shapes?: Node
  cellRegions?: unknown
}

/** How many tiles the map is, holding every tile layer whole. */
function areaOf(map: Node) {
  const size = map.size as Node
  const tile = map.tile as Node
  const tiles = storedLayersIn(map.layers).filter((l) => Array.isArray(l.tiles))
  const span = (length: unknown, step: unknown, key: 'columns' | 'rows') =>
    Math.max(1, Math.ceil((Number(length) || 1) / (Number(step) || 1)), ...tiles.map((l) => Number(l[key]) || 0))
  return areaFrom0(span(size.w, tile.w, 'columns'), span(size.h, tile.h, 'rows'))
}

/** Pieces, conditions and positions anywhere in a stored value, named as they are now. */
const current = (value: unknown, layerOf: LayerOfMap): unknown =>
  [convertRunStoryboard, convertMergedPieces, convertConditionGroups].reduce((v, convert) => convert(v).value, layeredSpots(value, layerOf).value)

/** One flat map (`id`) as it is stored now, and the Storyboards its triggers run. */
export function layeredMap(raw: Node, id: string, context: MapContext): MapConverted {
  const { size, shapes, triggers, spawners, spawnPoints, subdivision, layers, ...rest } = raw
  const zones = convertTriggers(current(context.triggers ?? triggers, context.layerOf), id)
  const written = nodes(spawners).filter((s) => hasPlayText(s)).map((s) => `${text(s.name) || 'Spawner'}: what was written on it`)
  const things = convertCollisionTypes(convertObjectLayers(current(convertPlayText(layers).value, context.layerOf)).value).value
  const layer: Node = {
    id: groundLayerId(id),
    kind: 'map',
    name: text(raw.name) || id,
    visible: true,
    opacity: 1,
    offset: { x: 0, y: 0 },
    zoom: { min: null, max: null },
    area: areaOf(raw),
    layers: things,
    collision: { types: [], chunks: {} },
    shapes: context.shapes ?? shapes ?? {},
    triggers: zones.triggers,
    spawners: spawners ?? [],
    ...(spawnPoints === undefined ? {} : { spawnPoints })
  }
  const moved = convertMapCells({ instance: { ...rest, id, size, layers: [layer], ...(subdivision === undefined ? {} : { subdivision }) }, cellRegions: context.cellRegions ?? {} }).value as Node
  if (!isNode(moved.instance)) throw new Error(`${text(raw.name) || id} could not be read.`)
  const { size: _size, ...map } = moved.instance
  return { map: inChunkedForm(map) as Node, boards: zones.boards, cellRegions: (moved.cellRegions ?? {}) as Record<string, string>, lost: [...zones.lost, ...written] }
}

/** What stands on a stored map, for checking that a conversion kept all of it: each thing's id, and how many tiles are painted. */
export interface MapTally {
  tiles: number
  layers: string[]
  objects: string[]
  shapes: string[]
  triggers: string[]
  spawners: string[]
  /** The triggers that did something. */
  acting: string[]
}

const ids = (list: unknown): string[] => nodes(list).map((n) => text(n.id)).sort()
const painted = (tiles: unknown): number => (Array.isArray(tiles) ? tiles.reduce((n: number, t) => (t ? n + 1 : n), 0) : 0)

/** A trigger that did something, as stored before (a type, a Storyboard, a flag) or now (a target). */
const acts = (t: Node): boolean =>
  nodes(t.targets).length > 0 || Boolean(text(t.type) || text(t.setsFlag) || text(t.storyboardId)) || (isNode(t.graph) && nodes(t.graph.nodes).length > 0)

/** A map as stored flat, or as `inChunkedForm` holds it now: only what any version could read (a trigger with a shape, a spawner with a creature). */
export function tallyMap(map: Node): MapTally {
  const layers = storedLayersIn(map.layers).filter((l) => findMapLayerType(text(l.kind)))
  const spaces = [map, ...layers.filter(isMapLayer)]
  const all = (key: string) => spaces.flatMap((s) => nodes(s[key]))
  const triggers = all('triggers').filter((t) => text(t.id) && cleanForm(t.shape))
  return {
    tiles: layers.reduce((n, l) => n + painted(l.tiles) + (isNode(l.chunks) ? Object.values(l.chunks).reduce((m: number, c) => m + painted(c), 0) : 0), 0),
    layers: ids(layers.filter((l) => !isMapLayer(l))),
    objects: ids(layers.filter((l) => l.kind === 'object')),
    shapes: spaces.flatMap((s) => Object.keys(cleanShapes(s.shapes))).sort(),
    triggers: ids(triggers),
    spawners: ids(all('spawners').filter((s) => text(s.monsterId).trim())),
    acting: ids(triggers.filter(acts))
  }
}

/** What `after` lacks of `before`, in words; empty when it holds all of it. */
export function tallyMissing(before: MapTally, after: MapTally): string[] {
  const out = before.tiles === after.tiles ? [] : [`${before.tiles} tiles became ${after.tiles}`]
  for (const key of ['layers', 'objects', 'shapes', 'triggers', 'spawners', 'acting'] as const) {
    const has = new Set(after[key])
    const gone = before[key].filter((id) => !has.has(id))
    if (gone.length) out.push(`${key} ${gone.join(', ')}`)
  }
  return out
}
