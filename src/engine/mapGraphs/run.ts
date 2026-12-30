import { graphTakes, seedNumber, type GraphValue, type GridArea, type MapGraphEnv } from '@shared/graphTypes'
import { BoundedGraphCache } from '@shared/mapGen/boundedCache'
import { graphSource, type GeneratedSource, type GraphSourceOptions } from '@shared/mapGen/generatedSource'
import { collisionLayersIn, type TileArea } from '@shared/mapLayers/collision'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapGraph } from '@shared/mapGraphs'
import { generatingWork } from '@shared/mapGen/generatingWork'
import { activeUse, storedRef, writeMapRef, type MapRef } from '@shared/mapGen/mapRef'
import { mapGraphLibrary } from '@shared/mapGen/nodes/library'
import { bakeInBatches, bakeTarget, generatorBake, madeLand, placeInBatches, type BakeInput, type PlaceSourceInput } from '@shared/mapBake'
import type { MapData } from '@shared/maps'
import type { ChunkedMapRead } from '../maps/chunkFiles'
import type { SaveEdit } from '../maps/undoRecord'
import type { WorkMade } from '@shared/work'
import { bakeOutline, storedBakeHost } from '../maps/bakeHost'
import { engineBakeBatch } from '../maps/bakeBatch'
import { terrainSource } from '../maps/terrainSource'
import { engineWork } from '../util/work'
import { maps } from '../maps/store'
import { worlds } from '../worlds/store'
import { readMapWindowIn, storedMapOutline, syncSavedMapGraphs } from './host'

/**
 * A graph as a generated source (`graphSource`), its first run reported as work (on the map `subject`, when it is for
 * one), in nodes; a failure is thrown on to the caller, which routes it.
 */
export function reportedSource(graph: MapGraph, options: Omit<GraphSourceOptions, 'work'>, subject?: string, blocking = false): ReturnType<typeof graphSource> {
  return engineWork.run({ ...generatingWork(graph, subject), ...(blocking ? { blocking: true, immediate: true } : {}) }, (work) => graphSource(graph, { ...options, work }), true)
}

export interface MapGraphRun {
  graph: MapGraph
  /** Its result, worked out an area at a time as it is baked; null when it gives no Map. */
  source: GeneratedSource | null
  issues: string[]
}

/** How a graph from the graph library is run: its size and seed (its own when not given), and the map it is for. */
export interface GraphRunOptions {
  width?: number
  height?: number
  seed?: string | number
  targetMap?: MapRef | null
  inputs?: Record<string, GraphValue>
}

/**
 * What a graph that changes a map is given from the map it changes (the map inside it the reference names, else its
 * only complete map): reads its entire `layer.area` (all chunks — generated, stamped, expanded, negative, or painted)
 * an area at a time, using exact stored `made` data where available and synthesizing from ground tiles elsewhere.
 * With `from`, it is read from there: the map as it was before a change now being written a batch at a time.
 */
export function givenFrom(
  ref: MapRef | null | undefined,
  graph: MapGraph,
  from?: ChunkedMapRead
): { given: NonNullable<MapGraphEnv['givenReader']>; into: string; area: TileArea; width: number; height: number } {
  if (!ref) throw new Error(`${graph.name} changes a map: say which map.`)
  const stored = storedRef(ref)
  const map = storedMapOutline(stored)
  if (!map) throw new Error(`There is no map "${writeMapRef(ref)}".`)
  const layer = bakeTarget(map, ref.inside)
  if (!layer) throw new Error(`${map.name} has no map layer to change.`)
  const area = layer.area
  const terrain = terrainSource()
  const read = async (subArea: GridArea): Promise<GraphValue> => {
    const mapArea: GridArea = {
      column: area.column + subArea.column,
      row: area.row + subArea.row,
      columns: subArea.columns,
      rows: subArea.rows
    }
    const sourceRead = from ?? storedTarget(ref).read()
    const value = readMapWindowIn(sourceRead, layer.id, mapArea, (img) => terrain.atlas(img))
    if (!value) throw new Error(`${layer.name}’s map data can’t be read.`)
    return { kind: 'map', map: value }
  }
  return { given: { read, key: `${writeMapRef(ref)}:${layer.id}:${area.column},${area.row}` }, into: layer.id, area, width: area.columns, height: area.rows }
}

/**
 * The size in tiles a graph run onto a referenced map is made at: the land its map layer (the one named, else its first)
 * was generated with, else how far that map layer reaches right of and below tile 0,0, where the result goes.
 */
function sizeOf(ref: MapRef): { width: number; height: number } | null {
  const map = storedMapOutline(storedRef(ref))
  if (!map) return null
  const all = collisionLayersIn(map.layers)
  const layer = ref.inside ? all.find((l) => l.id === ref.inside) : all[0]
  if (!layer) {
    if (ref.inside) throw new Error(`${map.name} holds no such map any more.`)
    return null
  }
  const { column, row, columns, rows } = madeLand(layer) ?? layer.area
  return column + columns > 0 && row + rows > 0 ? { width: column + columns, height: row + rows } : null
}

/** A graph from the graph library (built-in, saved, Module), at the size and seed it is to be run with. */
export function libraryGraph(id: string, opts?: GraphRunOptions): MapGraph {
  if (!mapGraphLibrary.get(id)) syncSavedMapGraphs()
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
  const base =
    mapGraphLibrary.get(id)?.graph ??
    mapGraphLibrary
      .list()
      .find((entry) => entry.id === id || entry.id.endsWith(`:${id}`) || norm(entry.id).endsWith(norm(id)) || norm(entry.label) === norm(id))
      ?.graph
  if (!base) throw new Error(`There is no map graph "${id}".`)

  const land = opts?.targetMap ? sizeOf(opts.targetMap) : null
  return {
    ...base,
    width: opts?.width || land?.width || base.width,
    height: opts?.height || land?.height || base.height,
    ...(opts?.seed !== undefined ? { seed: String(opts.seed) } : {})
  }
}

/** Runs a graph from the graph library with no window open, putting its result nowhere (`applyMapGraph` puts it on a map). */
export async function runMapGraph(id: string, opts?: GraphRunOptions): Promise<MapGraphRun> {
  const sized = libraryGraph(id, opts)
  const targetMap = opts?.targetMap
  // A graph that changes a map is given it, at its size.
  const changes = graphTakes(sized, mapNodeRegistry) ? givenFrom(targetMap, sized) : null
  const graph = changes ? { ...sized, width: changes.width, height: changes.height } : sized
  const { source, issues } = await reportedSource(
    graph,
    {
      env: {
        seed: seedNumber(graph.seed),
        ...(changes ? { givenReader: changes.given } : {}),
        ...(opts?.inputs ? { inputs: opts.inputs } : {})
      },
      cache: new BoundedGraphCache(),
      gathered: new Map()
    },
    targetMap ? storedMapOutline(storedRef(targetMap))?.id : undefined
  )
  return { graph, source, issues }
}

/** Whether a reference names the same map as `target` (the same stored map, and the same map inside it). */
export function sameMap(target: MapRef, ref: MapRef): boolean {
  const world = (r: MapRef) => (r.kind === 'blueprint' ? null : r.world)
  const mapOf = (r: MapRef) => (r.kind === 'active' ? (worlds.exists(r.world) ? activeUse(worlds.meta(r.world), worlds.outlineUses(r.world))?.map ?? '' : '') : r.map)
  return world(target) === world(ref) && mapOf(target) === mapOf(ref) && (target.inside ?? '') === (ref.inside ?? '')
}

/**
 * Bakes a generator's result into a stored map read a chunk at a time (`into`, else its only complete map; none: it gets
 * one), a batch of chunks at a time, each saved with `save` as it is made. Reported as work on the map, which can be
 * cancelled between batches. Returns the map's outline as saved.
 */
export async function bakeStored(read: ChunkedMapRead, input: Omit<BakeInput, 'map'>, into: StoredInto, outlineOf: (outline: MapData) => MapData = (outline) => outline): Promise<MapData> {
  let saved = read.outline
  const host = storedBakeHost(read, (edit) => void (saved = into.save(edit)))
  const start = generatorBake({ ...input, map: outlineOf(bakeOutline(read)) })
  await engineWork.run({ label: `Baking ${read.outline.name}`, area: 'maps', unit: 'sections', subject: read.outline.id, made: into.made, kept: true, blocking: true, immediate: true, cancellable: true }, (work) => bakeInBatches(start, ['generated'], host, engineBakeBatch(), work))
  return saved
}

/**
 * Places a generator's result into a complete map of a stored map read a chunk at a time (`placeInBatches`), a batch of
 * chunks at a time, each saved with `save` as it is made; with `generator` the map keeps the graph it was made from.
 * Reported as work on the map, which can be cancelled between batches. Returns the outline as saved.
 */
export async function placeStored(read: ChunkedMapRead, input: PlaceSourceInput, into: StoredInto, generator?: MapGraph): Promise<MapData> {
  let saved = read.outline
  const host = storedBakeHost(read, (edit) => void (saved = into.save(edit)))
  await engineWork.run({ label: `Generating into ${read.outline.name}`, area: 'maps', unit: 'sections', subject: read.outline.id, made: into.made, kept: true, blocking: true, immediate: true, cancellable: true }, (work) =>
    placeInBatches({ ...bakeOutline(read), ...(generator ? { generator } : {}) }, input, host, engineBakeBatch(), work)
  )
  return saved
}

/** A stored map a reference names: read as it is stored now (`read`), and saved an edit at a time (`save`). */
export interface StoredTarget {
  read(): ChunkedMapRead
  save: SaveEdit
  /** The entry a change to it is reported as making: the map, or the world whose map it is. */
  made: WorkMade
}

/** Where baked or placed chunks go: saved an edit at a time, reported as work making `made`. */
export type StoredInto = Pick<StoredTarget, 'save' | 'made'>

/** The stored map a reference names (a blueprint, or one of a world's maps; the world's other maps are only looked at as outlines). */
export function storedTarget(target: MapRef): StoredTarget {
  if (target.kind === 'blueprint') {
    const read = () => {
      const found = maps.read(target.map)
      if (!found) throw new Error(`There is no map "${target.map}".`)
      return found
    }
    read()
    return { read, save: (edit) => maps.saveParts(edit), made: { kind: 'map', id: target.map } }
  }
  if (!worlds.exists(target.world)) throw new Error(`There is no World "${target.world}".`)
  const uses = worlds.outlineUses(target.world)
  const use = target.kind === 'world' ? uses.find((u) => u.map === target.map) : activeUse(worlds.meta(target.world), uses)
  if (!use) throw new Error(target.kind === 'active' ? 'No one stands on a map in that World.' : `That World has no map "${target.map}".`)
  const read = () => {
    const found = worlds.mapRead(target.world, use.map)
    if (!found) throw new Error(`That World has no map "${use.map}".`)
    return found
  }
  read()
  let saved = use
  return { read, save: (edit) => (saved = worlds.saveMapInPlace(target.world, saved, edit, use.cellRegions ?? {})).instance, made: { kind: 'world', id: target.world } }
}
