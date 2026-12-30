import { createHash } from 'node:crypto'
import { childLayers, withChildren, type MapData, type MapLayer, type MapLayerData, type SpaceListed, type SpaceLists, type WorldMapUse } from '@shared/maps'
import { eachSpaceIn, mapSpaces, withEachSpace } from '@shared/mapLayers/completeMap'
import type { MapEdit, TileArea } from '@shared/mapLayers'
import { areaAround, areaBounds, areaUnder } from '@shared/mapLayers/area'
import { chunkPart } from '@shared/mapLayers/chunk'
import { thingBoxes } from '@shared/mapLayers/grownToHold'
import { withCompletePart } from '@shared/mapLayers/storedChunks'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { boundsHold, type Point } from '@shared/shapes'
import { eachLayer, type ChunkedMapRead } from '../maps/chunkFiles'

type Node = Record<string, unknown>

export const hashOf = (value: unknown) => createHash('sha256').update(JSON.stringify(value ?? null)).digest('hex')

/** Marks a baseline kept chunk by chunk (each chunk's part hashed on its own), as every baseline now is. */
export const BY_CHUNK = 'by-chunk'

/** The baseline key of one chunk of a layer kept by chunk. */
export const chunkKey = (layer: string, key: string) => `chunk/${layer}/${key}`

/** The baseline key of a complete map's cells (without their chunks). */
export const cellsKey = (layer: string) => 'cells/' + layer

/** A layer without the cells of the complete maps in it: a world's copy keeps its own cells apart from its tiles. */
export function withoutCells(layer: MapLayer): MapLayer {
  const { cells: _cells, ...rest } = layer as MapLayer & { cells?: unknown }
  const kids = childLayers(layer)
  return kids ? withChildren(rest as MapLayer, kids.map(withoutCells)) : (rest as MapLayer)
}

/** The baseline key of a map layer's area, and of the outline of what its generator made. */
const areaKey = (layer: string) => 'area/' + layer
const madeKey = (layer: string) => 'made/' + layer

/** The sorts of thing kept in each space, merged one thing at a time. */
const SPACE_LISTS: readonly (keyof SpaceLists)[] = ['triggers', 'spawners', 'spawnPoints', 'links']

/**
 * A layer as its baseline sees it: without its cells, and without what is merged on its own (what is placed in its
 * spaces, thing by thing; how far each reaches, so growing a map changes nothing else about it; what was made there).
 */
function layerItem(layer: MapLayer): Node {
  const bare = withoutCells(layer)
  const [item] = eachSpaceIn([bare], ({ triggers: _t, spawners: _s, spawnPoints: _p, links: _l, ...rest }) => rest)
  const without = (l: MapLayer): Node => {
    const kids = childLayers(l)
    if (!kids) return l as unknown as Node
    const { area: _a, made: _m, layers: _l, ...rest } = l as unknown as Node
    return { ...rest, layers: kids.map(without) }
  }
  return without(item)
}

export const itemHash = (field: string, item: unknown) => hashOf(field === 'layers' ? layerItem(item as MapLayer) : item)

/** The baseline key of one thing placed in a space. */
const spaceKey = (field: string, space: string) => `${field}/${space}`

/** The baseline of a map's outline alone: each field, each layer by id, and each thing placed in each space by id. */
export function outlineHashes(outline: MapData): Record<string, string> {
  const hashes: Record<string, string> = {}
  for (const [field, value] of Object.entries(outline)) {
    hashes[field] = hashOf(value)
    if (Array.isArray(value)) for (const item of value) if (item?.id) hashes[field + '/' + item.id] = itemHash(field, item)
  }
  for (const space of mapSpaces(outline)) {
    hashes[areaKey(space.id)] = hashOf(space.area)
    hashes[madeKey(space.id)] = hashOf(space.made)
    for (const field of SPACE_LISTS) for (const item of space[field] ?? []) hashes[spaceKey(field, space.id) + '/' + item.id] = hashOf(item)
  }
  return hashes
}

/** What a world's copy was made from, to tell later what the world changed: its outline's, its cells' and each chunk's hash (each chunk read alone). */
export function templateHashes(read: ChunkedMapRead): Record<string, string> {
  const hashes: Record<string, string> = { [BY_CHUNK]: '1', ...outlineHashes(read.outline) }
  for (const [id, info] of Object.entries(read.layers)) {
    if (info.cells !== undefined) hashes[cellsKey(id)] = hashOf(info.cells)
    for (const key of info.chunks) hashes[chunkKey(id, key)] = hashOf(read.part(id, key))
  }
  return hashes
}

/** A layer with what says how its chunks read (its collision's types, the outline of what was made there) as `from` has it. */
function withChunkOutline(layer: Node, from: Node): Node {
  if (from.collision === undefined) return layer
  const { made: _old, ...rest } = layer
  return { ...rest, collision: from.collision, ...(from.made === undefined ? {} : { made: from.made }) }
}

/** The ids of the layers kept by chunk in one space: its own and its tile layers', not those of a space inside it. */
function chunkedIn(space: MapLayerData): string[] {
  const inner = new Set(mapSpaces({ layers: space.layers } as MapData).flatMap((l) => [l.id, ...tileLayersIn(l.layers).map((t) => t.id)]))
  return [space.id, ...tileLayersIn(space.layers).map((t) => t.id).filter((id) => !inner.has(id))]
}

/** Every stored layer of a map's outline (at any depth) by id. */
function storedLayers(outline: MapData): Map<string, Node> {
  const out = new Map<string, Node>()
  eachLayer(outline.layers, (l) => {
    out.set(String(l.id), l)
    return l
  })
  return out
}

/**
 * A world's copy of a map brought up to its template (`template`), reading both a chunk at a time: what the world left as
 * the template was (by the baseline `use.templateHashes`) takes the template's, and what it changed (added, edited,
 * deleted) stays, chunk by chunk. A layer whose chunks no longer mean the same in both (cells laid out anew, collision
 * types changed) takes the template's if the world left them all as they were, else keeps the world's. How far a map
 * layer reaches is merged on its own: it holds all that ends up in it, and the world's `marks` (door spots). With `reset`, all of
 * it is the template's. Returns the use and the edit that makes the copy so (only the chunks that change), to save as
 * any chunked edit is, and the template's chunks it takes (`taken`, read when written: `refreshEdits`).
 */
export function refreshTemplate(use: WorldMapUse, instance: ChunkedMapRead, template: ChunkedMapRead, reset: boolean, marks: (layer: string) => readonly Point[] = () => []): { use: WorldMapUse; edit: MapEdit; taken: Record<string, string[]> } {
  const local = instance.outline
  const incoming = template.outline
  const before = use.templateHashes ?? {}
  if (!reset && !use.templateHashes) throw new Error('Cannot merge template changes without a recorded baseline for ' + use.map)
  if (!reset && !before[BY_CHUNK]) throw new Error('The baseline of ' + use.map + ' is not kept chunk by chunk yet. Run the conversion of World map baselines first.')
  // `prefix` names the list in the baseline; `field` how its things are hashed.
  const merge = <T extends { id: string }>(prefix: string, field: string, mine: T[], theirs: T[]): T[] => {
    if (reset) return theirs
    const fresh = new Map(theirs.map((item) => [item.id, item]))
    const kept = mine.flatMap((item) => {
      const key = prefix + '/' + item.id
      const next = fresh.get(item.id)
      fresh.delete(item.id)
      if (before[key] !== itemHash(field, item)) return [item]
      return next ? [next] : []
    })
    return [...kept, ...theirs.filter((item) => fresh.has(item.id) && !before[prefix + '/' + item.id])]
  }
  let next: MapData = { ...incoming }
  if (!reset) {
    for (const [field, value] of Object.entries(local)) {
      if (field !== 'updatedAt' && before[field] !== hashOf(value)) next = { ...next, [field]: value }
    }
    if (before.layers !== hashOf(local.layers)) next = { ...next, layers: merge('layers', 'layers', local.layers, incoming.layers) }
  }
  // What is placed in each space, thing by thing: what the world left as the template had it follows the template.
  const spaceOf = (map: MapData, id: string): MapLayerData | undefined => mapSpaces(map).find((l) => l.id === id)
  next = withEachSpace(next, (space) => {
    const ours: SpaceListed = spaceOf(local, space.id) ?? {}
    const given: SpaceListed = spaceOf(incoming, space.id) ?? {}
    const at = (field: keyof SpaceLists) => spaceKey(field, space.id)
    return {
      ...space,
      triggers: merge(at('triggers'), 'triggers', ours.triggers ?? [], given.triggers ?? []),
      spawners: merge(at('spawners'), 'spawners', ours.spawners ?? [], given.spawners ?? []),
      spawnPoints: merge(at('spawnPoints'), 'spawnPoints', ours.spawnPoints ?? [], given.spawnPoints ?? []),
      links: merge(at('links'), 'links', ours.links ?? [], given.links ?? [])
    }
  })
  // The template's new baseline: each of its chunks' hashes, read once, to compare against.
  const baseline = templateHashes(template)
  const mine = storedLayers(local)
  const theirs = storedLayers(incoming)
  const cells: MapEdit['cells'] = {}
  const parts: MapEdit['parts'] = {}
  // The template's chunks taken are only named here: they are read when written, a batch at a time (`refreshEdits`).
  const taken: Record<string, string[]> = {}
  // The chunks that stay as the world changed them.
  const stayed: Record<string, string[]> = {}
  const take = (id: string, keys: Iterable<string>, gone: Iterable<string>, changed: Record<string, unknown> = {}) => {
    const out: Record<string, unknown> = { ...changed }
    for (const key of gone) out[key] = null
    if (Object.keys(out).length) parts[id] = out
    const named = [...keys]
    if (named.length) taken[id] = named
  }
  const layers = eachLayer(next.layers, (layer, stored) => {
    const id = String(layer.id)
    const ours = instance.layers[id]
    const given = template.layers[id]
    if (!given) {
      if (ours?.cells !== undefined) cells[id] = ours.cells
      stayed[id] = ours?.chunks ?? []
      return layer
    }
    const has = new Set(ours?.chunks ?? [])
    if (!ours) {
      take(id, given.chunks, [])
      if (given.cells !== undefined) cells[id] = given.cells
      return layer
    }
    const own = mine.get(id) ?? {}
    const from = theirs.get(id) ?? {}
    // What was made there follows the template, at whatever size it was made, unless the world made its own.
    const follows = before[madeKey(id)] === hashOf(own.made)
    const remade = hashOf(own.made) !== hashOf(from.made)
    const same = stored.sameChunking({ ...own, made: undefined, cells: ours.cells }, { ...from, made: undefined, cells: given.cells })
    if (!same || reset || (remade && !follows && before[madeKey(id)] !== hashOf(from.made))) {
      // Chunks that don't mean the same can't be mixed: the template gives them all only if the world left every one as
      // the template had it; else the world's stay. What stands in the layer is merged either way.
      const untouched = () =>
        (ours.cells === undefined || before[cellsKey(id)] === hashOf(ours.cells)) && ours.chunks.every((key) => before[chunkKey(id, key)] === hashOf(instance.part(id, key)))
      if (reset || untouched()) {
        const giving = new Set(given.chunks)
        take(id, given.chunks, [...has].filter((key) => !giving.has(key)))
        if (given.cells !== undefined) cells[id] = given.cells
        return withChunkOutline(layer, from)
      }
      if (ours.cells !== undefined) cells[id] = ours.cells
      stayed[id] = ours.chunks
      return withChunkOutline(layer, own)
    }
    const changed: Record<string, unknown> = {}
    const keys: string[] = []
    const gone: string[] = []
    const theirsHas = new Set(given.chunks)
    for (const key of new Set([...has, ...given.chunks])) {
      const was = before[chunkKey(id, key)]
      if (has.has(key)) {
        const part = instance.part(id, key)
        if (was === undefined || was !== hashOf(part)) {
          ;(stayed[id] ??= []).push(key)
          // The world's own chunk stays, over what the template now has made there.
          if (follows && remade) changed[key] = withCompletePart(part, 'made', theirsHas.has(key) ? (template.part(id, key) as Node | undefined)?.made : undefined)
          continue
        }
        // The world's chunk is as the template had it: it follows the template.
        if (!theirsHas.has(key)) gone.push(key)
        else if (baseline[chunkKey(id, key)] !== was) keys.push(key)
      } else if (theirsHas.has(key) && was === undefined) keys.push(key)
    }
    take(id, keys, gone, changed)
    if (ours.cells !== undefined) cells[id] = ours.cells
    return withChunkOutline(layer, { ...own, ...(follows ? { made: from.made } : {}) })
  })
  next = { ...next, layers: layers as MapLayer[] }
  // How far each map layer reaches, last: it holds everything that ended up in it.
  next = withEachSpace(next, (space) => {
    const ours = spaceOf(local, space.id)
    const given = spaceOf(incoming, space.id)
    if (!ours || !given || reset) return given ? { ...space, area: given.area } : space
    const was = before[areaKey(space.id)]
    let area = was === hashOf(ours.area) ? given.area : was === hashOf(given.area) ? ours.area : areaAround(ours.area, given.area)
    const hold = (tiles: TileArea | null) => {
      if (tiles) area = areaAround(area, tiles)
    }
    for (const id of chunkedIn(space)) {
      for (const key of stayed[id] ?? []) hold(chunkPart(ours.area, key))
      for (const key of taken[id] ?? []) hold(chunkPart(given.area, key))
    }
    // What the world put in it keeps its ground; what stood off the map stays off it.
    const stood = areaBounds(ours.area, local.tile)
    const theirThings = thingBoxes(incoming, given)
    for (const [key, { box }] of thingBoxes(next, space)) if (!theirThings.has(key) && boundsHold(stood, box)) hold(areaUnder(box, next.tile))
    for (const at of marks(space.id)) if (boundsHold(stood, at)) hold(areaUnder({ ...at, w: 0, h: 0 }, next.tile))
    return { ...space, area }
  })
  return { use: { ...use, instance: next, templateHashes: baseline }, edit: { map: next, cells, parts }, taken }
}

/**
 * The edits that bring a world's copy up to its template (`refreshTemplate`), to save one after another: first its
 * outline, cells and the chunks that go, then the template's chunks it takes, `batch` at a time, each read from the
 * template only as its edit is made.
 */
export function* refreshEdits(edit: MapEdit, taken: Record<string, string[]>, template: ChunkedMapRead, batch: number): Generator<MapEdit> {
  yield edit
  const keys = Object.entries(taken).flatMap(([id, list]) => list.map((key) => [id, key] as const))
  const size = Math.max(1, Math.floor(batch))
  for (let at = 0; at < keys.length; at += size) {
    const parts: MapEdit['parts'] = {}
    for (const [id, key] of keys.slice(at, at + size)) (parts[id] ??= {})[key] = template.part(id, key)
    yield { map: edit.map, cells: edit.cells, parts }
  }
}
