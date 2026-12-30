import { childLayers, cleanLayers, withChildren, type MapData, type MapLayer, type MapLayerData, type MapLook, type MapSpace, type MapSpot, type TileLayerData, type WorldMapUse } from '../maps'
import type { WorkTracker } from '../work'
import { mapSpace } from './completeMap'
import { areaShared } from './area'
import { COLLISION_CHUNK, chunkCorner, chunkInside, chunkKeyAt, chunkKeysOver, chunkPart, chunkSlot, keysSpan } from './chunk'
import type { LayerReader, TileArea } from './collision'
import { findMapLayerType, type StoredChunks } from './registry'
import type { ChunkGrid } from './chunkGrid'
import { sameValue } from '../sameValue'

/** Per layer kept by chunk: the chunks it has in its store and each one's saved version, and a complete map's cells without their chunks. */
export type OutlineLayers = Record<string, { chunks: string[]; versions: Record<string, string>; cells?: unknown }>

/** One of a world's maps as read a chunk at a time: its map with every chunked part left out, and what each chunked layer has. */
export interface WorldMapOutline {
  use: WorldMapUse
  layers: OutlineLayers
  /** Changes whenever the stored map or any of its chunks changes. */
  version: string
  /** Whether it has an overview made for all of it, to draw it from afar. */
  overview: boolean
}

/** A map (not one of a world's) as read a chunk at a time: the map with every chunked part left out, and what each chunked layer has. */
export interface MapOutline {
  map: MapData
  layers: OutlineLayers
  /** Changes whenever the stored map or any of its chunks changes. */
  version: string
  /** Whether it has an overview made for all of it, to draw it from afar. */
  overview: boolean
}

/**
 * An edit to a map held a chunk at a time, as saved: the map without its chunked parts, each complete map's cells without
 * their chunks (by layer id), and per layer id the chunks the edit changed (null: now empty), by chunk key.
 */
export interface MapEdit {
  map: MapData
  cells: Record<string, unknown>
  parts: Record<string, Record<string, unknown>>
}

/** The saved version of some chunks, by layer id and chunk key; one that is not there has no chunk. */
export type ChunkVersions = Record<string, Record<string, string>>

/** An edit to a map's outline only (its name, tags…): `map` is its outline changed; every chunk and every cell stays as stored. */
export function outlineEdit(outline: Pick<MapOutline, 'map' | 'layers'>, map: MapData): MapEdit {
  const cells: Record<string, unknown> = {}
  for (const [id, layer] of Object.entries(outline.layers)) if (layer.cells !== undefined) cells[id] = layer.cells
  return { map, cells, parts: {} }
}

/** Reads some chunks of a stored map: per layer id, by chunk key; chunks it doesn't have are left out. */
export type ChunkFetch = (want: Record<string, string[]>) => Promise<Record<string, Record<string, unknown>>>

/** Pictures of one level of the overview of one space (map layer) of a stored map, by key (base64 RGBA; null for none). */
export type OverviewFetch = (space: string, level: number, keys: string[]) => Promise<Record<string, string | null>>

/** Chunks as they are drawn at middle zoom, made when they were saved: per tile layer by chunk key, a PNG (base64) and the saved version of the chunk it shows. */
export type SavedChunkPictures = Record<string, Record<string, { version: string; png: string }>>

/** Reads some chunks' saved pictures: per tile layer, by chunk key; one with no picture of it as it is now is left out. */
export type ChunkPictureFetch = (want: Record<string, string[]>) => Promise<SavedChunkPictures>

/** Chunks an area doesn't need held (a layer's chunk already drawn as a picture, say): `true` leaves it out. */
export type ChunkSkip = (layer: string, key: string) => boolean

/** Options controlling how `HeldMap.need()` schedules IPC chunk fetches. */
export interface NeedOptions {
  /** When true, reads silently in the background without emitting `WorkTracker` items. */
  quiet?: boolean
  /** Maximum number of batches in flight at once (omit for parallel default; `1` for sequential background warm-up). */
  concurrency?: number
  /** Chunks per IPC batch (defaults to `HELD_READ_BATCH`). */
  batchSize?: number
}

/** Describes which areas and layers changed in a `HeldMap` notification so subscribers can ignore off-screen tile churn. */
export interface HeldChangeEvent {
  /** Space areas touched by this load or eviction (empty when `full` is true). */
  readonly areas: readonly SpaceArea[]
  /** Layer ids whose held chunks changed. */
  readonly layers: ReadonlySet<string>
  /** True when a complete map's collision/cells layer changed (affecting `held.map()`). */
  readonly hasCollisionOrCells: boolean
  /** True on outline refresh or edit where any area/layer may have changed. */
  readonly full: boolean
}

const NO_SKIP: ChunkSkip = () => false

/** How many chunks one read of a held map asks for at once, so a big load comes in (and is counted) a part at a time. */
export const HELD_READ_BATCH = 4

/** How many chunks a set of chunks per layer holds. */
const chunkCount = (want: Readonly<Record<string, readonly string[]>>): number => Object.values(want).reduce((sum, keys) => sum + keys.length, 0)

/** Chunks per layer cut into parts of at most `most` chunks, each still per layer. */
function batchesOf(want: Readonly<Record<string, readonly string[]>>, most: number): Record<string, string[]>[] {
  const parts: Record<string, string[]>[] = []
  let part: Record<string, string[]> = {}
  let size = 0
  for (const [id, keys] of Object.entries(want)) {
    for (const key of keys) {
      if (size === most) {
        parts.push(part)
        part = {}
        size = 0
      }
      const list = part[id] ?? []
      list.push(key)
      part[id] = list
      size++
    }
  }
  if (size) parts.push(part)
  return parts
}

type Node = Record<string, unknown>

const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** A layer kept by chunk, where it sits on the map (in tiles), and the other places it is read from. */
interface Placed {
  layer: MapLayer
  /** The space (map layer) it is in. */
  space: string
  /** The tiles its 0,0 is read at: where it is drawn, and (a tile layer inside a complete map) where that map reads it. */
  origins: { left: number; top: number }[]
}

/** A tile area of one space (map layer) of a map: what holding chunks is asked for, since every space has its own 0,0. */
export interface SpaceArea extends TileArea {
  space: string
}

/** An edit reached chunks that aren't held: read `areas` (map tiles) and edit again. */
export class ChunksNotHeld extends Error {
  constructor(readonly areas: SpaceArea[]) {
    super('This change reaches parts of the map that are not loaded yet.')
  }
}

/** Every layer of a map kept by chunk, its space, and where it is read in it (in tiles). */
function placedLayers(outline: MapData): Placed[] {
  const tile = outline.tile
  const placed: Placed[] = []
  const walk = (list: readonly MapLayer[], x: number, y: number, reader: { left: number; top: number } | null, space: string) => {
    for (const layer of list) {
      const type = findMapLayerType(layer.kind)
      // A map layer is a space of its own: it and what is in it are read from its 0,0.
      const own = Boolean(type?.collision)
      const ox = own ? 0 : x + layer.offset.x
      const oy = own ? 0 : y + layer.offset.y
      const at = { left: Math.round(ox / Math.max(1, tile.w)), top: Math.round(oy / Math.max(1, tile.h)) }
      const inside = own ? layer.id : space
      if (type?.stored) placed.push({ layer, space: inside, origins: reader ? [at, reader] : [at] })
      const kids = childLayers(layer)
      if (kids) walk(kids, ox, oy, own ? at : reader, inside)
    }
  }
  walk(outline.layers, 0, 0, null, '')
  return placed
}

/** Where (in its space's tiles) a placed layer's chunk (its own key) is read. */
function placedAt(p: Placed, key: string): SpaceArea[] {
  const [column, row] = chunkCorner(key)
  return p.origins.map((o) => ({ space: p.space, column: o.left + column, row: o.top + row, columns: COLLISION_CHUNK, rows: COLLISION_CHUNK }))
}

/** Where (in its space's tiles) an area of a layer kept by chunk (in its own tiles) is read: what to hold to change it there. */
export function layerAreas(map: MapData, layerId: string, area: TileArea): SpaceArea[] {
  return placedLayers(map)
    .filter((p) => p.layer.id === layerId)
    .flatMap((p) => p.origins.map((o) => ({ ...area, space: p.space, column: o.left + area.column, row: o.top + area.row })))
}

/** Each chunk list a layer keeps, as a set to find a key in (made once per list). */
const keptSets = new WeakMap<readonly string[], Set<string>>()

const NO_CHUNKS: readonly string[] = []

/** A chunk list as a set (made once per list). */
const keptSet = (list: readonly string[]): Set<string> => keptSets.get(list) ?? keptSets.set(list, new Set(list)).get(list)!

/** The tiles each chunk list covers (worked out once per list). */
const listSpan = new WeakMap<readonly string[], TileArea | null>()

function spanOf(list: readonly string[]): TileArea | null {
  const had = listSpan.get(list)
  if (had !== undefined) return had
  const span = keysSpan(list)
  listSpan.set(list, span)
  return span
}

/** Fast structural equality for stored chunk payloads (numeric arrays, typed arrays, and plain records) without `JSON.stringify`. */
export function sameStoredPart(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i] && !sameStoredPart(a[i], b[i])) return false
    }
    return true
  }
  if (Array.isArray(b)) return false
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || a.constructor !== b.constructor || a.byteLength !== b.byteLength) return false
    const ua = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
    const ub = new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
    for (let i = 0; i < ua.length; i++) if (ua[i] !== ub[i]) return false
    return true
  }
  const oa = a as Record<string, unknown>
  const ob = b as Record<string, unknown>
  const keysA = Object.keys(oa)
  if (keysA.length !== Object.keys(ob).length) return false
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i]
    if (!Object.hasOwn(ob, k) || !sameStoredPart(oa[k], ob[k])) return false
  }
  return true
}

const samePart = sameStoredPart

/** Whether two chunk lists name the same chunks. */
const sameKeys = (a: readonly string[], b: readonly string[] = NO_CHUNKS): boolean => a.length === b.length && b.every((key) => keptSet(a).has(key))

/** Every layer of a list by id, at any depth. */
function layersById(list: readonly MapLayer[], into = new Map<string, MapLayer>()): Map<string, MapLayer> {
  for (const layer of list) {
    into.set(layer.id, layer)
    const kids = childLayers(layer)
    if (kids) layersById(kids, into)
  }
  return into
}

/** A layer `joined` made: the outline layer it was made from and the chunks that were held then. */
interface Joined {
  outline: MapLayer
  held: ReadonlySet<string>
}

/** A layer `joined` made, and what it was made from. */
interface JoinedLayer {
  outline: MapLayer
  cells: unknown
  kids: readonly MapLayer[] | null
  parts: ReadonlyMap<string, unknown>
  made: MapLayer
}

const NO_PARTS: ReadonlyMap<string, unknown> = new Map()

const sameLayers = (a: readonly MapLayer[] | null, b: readonly MapLayer[] | null): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((layer, i) => layer === b[i]))

const samePartsHeld = (a: ReadonlyMap<string, unknown>, b: ReadonlyMap<string, unknown>): boolean => {
  if (a.size !== b.size) return false
  for (const [key, part] of a) if (b.get(key) !== part) return false
  return true
}

/** A layer kept by chunk made from its outline layer (`filled`: its children as made) with these chunks put in. */
function joinedAnew(layer: MapLayer, parts: ReadonlyMap<string, unknown>, filled: readonly MapLayer[] | null, cells: unknown, stored: StoredChunks): MapLayer {
  const own = (filled ? withChildren(layer, [...filled]) : layer) as unknown as Node
  const { kept } = stored.split(cells === undefined ? own : { ...own, cells })
  return stored.join(kept, Object.fromEntries(parts)) as unknown as MapLayer
}

/** `last.made` with only the chunks put in, changed or taken out since it was made (and its children as made now). */
function rejoined(last: JoinedLayer, parts: ReadonlyMap<string, unknown>, filled: readonly MapLayer[] | null, stored: StoredChunks): MapLayer {
  const changed: Node = {}
  for (const [key, part] of parts) if (last.parts.get(key) !== part) changed[key] = part
  const gone = [...last.parts.keys()].filter((key) => !parts.has(key))
  const kidsSame = sameLayers(last.kids, filled)
  if (!gone.length && !Object.keys(changed).length && kidsSame) return last.made
  const joined = gone.length || Object.keys(changed).length ? (stored.join(last.made as unknown as Node, changed, gone) as unknown as MapLayer) : last.made
  return filled && !kidsSame ? withChildren(joined, [...filled]) : joined
}

const sameFields = (a: Node, b: Node): boolean => {
  const keys = Object.keys(b)
  return keys.length === Object.keys(a).length && keys.every((key) => key in a && a[key] === b[key])
}

/**
 * `made` with each chunked part (its cells, its painted collision) that came out as it was in `last` being that same
 * object: what was read from the cells is not read again because a tile was painted.
 */
function keptParts(last: MapLayer, made: MapLayer): MapLayer {
  const was = last as unknown as Node
  const kept: Node = {}
  for (const [field, now] of Object.entries(made)) {
    const before = was[field]
    if (before === now || !isNode(before) || !isNode(now) || !isNode(before.chunks) || !isNode(now.chunks)) continue
    if (sameFields(before.chunks, now.chunks) && sameValue({ ...before, chunks: null }, { ...now, chunks: null })) kept[field] = before
  }
  return Object.keys(kept).length ? ({ ...made, ...kept } as MapLayer) : made
}

/** A layer kept by chunk without its chunked parts and cells (`node`), cleaned as an edit keeps it, with these children. */
function cleanOutline(node: Node, kids: readonly MapLayer[] | null | undefined): MapLayer {
  const [clean] = cleanLayers([kids ? { ...node, layers: [] } : node])
  return kids ? withChildren(clean, [...kids]) : clean
}

/**
 * A map's outline as an edit keeps it (`HeldMap.edit`): with nothing its chunks hold, nor its cells' layout, which a
 * stored outline has. Two of them differ only when something other than that does.
 */
export function editedOutline(map: MapData): MapData {
  const strip = (layer: MapLayer): MapLayer => {
    const kids = childLayers(layer)?.map(strip)
    const stored = findMapLayerType(layer.kind)?.stored
    if (!stored) return kids ? withChildren(layer, kids) : layer
    const { cells: _cells, ...kept } = stored.split(layer as unknown as Node).kept
    return cleanOutline(kept, kids)
  }
  return { ...map, layers: map.layers.map(strip) }
}

/** What an edit changes in one layer kept by chunk. */
interface LayerChange {
  id: string
  parts: Map<string, unknown>
  info: OutlineLayers[string]
}

/**
 * A map held a chunk at a time: the outline (the map without its chunked parts) and only the chunks loaded for the
 * areas in use (`need`, `keep`). It reads tiles and painted collision for walking and drawing (a chunk that wasn't
 * loaded can't be read), and `map()` is the map with the held chunks' painted collision and cells put in.
 */
export class HeldMap implements LayerReader, MapLook {
  private parts = new Map<string, Map<string, unknown>>()
  private loading = new Map<string, Promise<void>>()
  private placed: Placed[] = []
  private shown: MapData | null = null
  private version = 0
  private mapChanges = 0
  private listeners = new Set<() => void>()
  private changeListeners = new Set<(ev: HeldChangeEvent) => void>()
  private mapListeners = new Set<() => void>()
  private refreshed = new Set<(areas: SpaceArea[], chunks: Record<string, string[]>) => void>()
  private pinned = new Map<string, { areas: readonly SpaceArea[]; skip: ChunkSkip }>()
  private views = new Map<string, { areas: readonly SpaceArea[]; skip: ChunkSkip }>()
  /** How many times what each chunk (`"<layer>|<key>"`) holds changed, so what is drawn from it can tell. */
  private readCounts = new Map<string, number>()
  /** The saved version each chunk was counted at: let go and read again at the same one, it is the same chunk. */
  private readonly countedAt = new Map<string, string>()
  /** Counts refreshes, so a read begun before the store changed is not kept. */
  private generation = 0
  /** Per layer kept by chunk, how many times its chunks changed (edited, or changed in the store): names what it holds now. */
  private revisions = new Map<string, number>()
  /** Held chunks (`"<layer>|<key>"`) changed by an edit and not saved yet (null: emptied): never let go, nor read over. */
  private dirty = new Set<string>()
  /** Each complete map's cells without their chunks, as last read or edited. */
  private cells = new Map<string, unknown>()
  /** Complete maps whose cells were edited and not saved yet. */
  private cellsEdited = new Set<string>()
  /** The layers `joined` made, so an edit can tell what it changed from what was held when it was made. */
  private made = new WeakMap<MapLayer, Joined>()
  /** Counts changes to which chunks the layers have (`listRevision`). */
  private listChanges = 0
  private whole: { outline: MapData; version: number; map: MapData } | null = null
  /** Per layer kept by chunk, the layer `joined` last made and what it was made from, so only what changed is put in again. */
  private joinedLayers = new Map<string, JoinedLayer>()
  /** Per complete map, the layer `map()` last made and what it was made from. */
  private shownLayers = new Map<string, Omit<JoinedLayer, 'cells'> & { info: unknown }>()

  constructor(
    private current: MapData,
    private layers: OutlineLayers,
    private readonly fetch: ChunkFetch,
    /** Where its overview is read, for drawing it from afar; none for a map that has no stored overview. */
    readonly overview: OverviewFetch | null = null,
    /** Where its chunk loads are reported (the window's tracker); none where loads are not shown. */
    private readonly work: WorkTracker | null = null,
    /** Where its chunks' saved pictures are read; none for a map whose store keeps none. */
    readonly chunkPictures: ChunkPictureFetch | null = null
  ) {
    this.placed = placedLayers(current)
    this.takeCells(layers)
  }

  private takeCells(layers: OutlineLayers): void {
    for (const [id, info] of Object.entries(layers)) {
      if (this.cellsEdited.has(id)) continue
      if (info.cells === undefined) this.cells.delete(id)
      else this.cells.set(id, info.cells)
    }
  }

  /** The map without its chunked parts, as last read from its store. */
  get outline(): MapData {
    return this.current
  }

  /**
   * The stored map changed: takes its new outline and lets go of the held chunks whose saved version changed (or that
   * it no longer has), so only those are read again. Tells `listenRefresh` where (map tiles) chunks changed.
   */
  refresh(outline: MapData, layers: OutlineLayers): void {
    if (outline === this.current) return
    const changed: SpaceArea[] = []
    const chunks: Record<string, string[]> = {}
    for (const p of this.placed) {
      const held = this.parts.get(p.layer.id)
      const was = this.layers[p.layer.id]?.versions ?? {}
      const now = layers[p.layer.id]?.versions ?? {}
      for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
        if (now[key] === was[key] || this.dirty.has(`${p.layer.id}|${key}`)) continue
        this.revise(p.layer.id)
        held?.delete(key)
        ;(chunks[p.layer.id] ??= []).push(key)
        changed.push(...placedAt(p, key))
      }
    }
    this.generation++
    this.listChanges++
    this.current = outline
    this.layers = this.withEdits(layers)
    this.placed = placedLayers(outline)
    this.takeCells(layers)
    this.shown = null
    for (const told of [...this.refreshed]) told(changed, chunks)
    this.touched({ areas: changed, layers: new Set(Object.keys(chunks)), hasCollisionOrCells: true, full: true })
  }

  /**
   * Calls `changed` with where (map tiles) chunks changed in the store, and which (per layer, its own keys), each time
   * the stored map changes; returns how to stop.
   */
  listenRefresh(changed: (areas: SpaceArea[], chunks: Record<string, string[]>) => void): () => void {
    this.refreshed.add(changed)
    return () => this.refreshed.delete(changed)
  }

  /** Counts what a layer's chunk held (0 before it is read): changes when it is edited or read with another saved version, never when it is only let go and read again. */
  reads(layer: string, key: string): number {
    return this.readCounts.get(`${layer}|${key}`) ?? 0
  }

  /** The saved version of a layer's chunk, held or not; undefined when it has edits not saved yet, or its store has none. */
  savedVersion(layer: string, key: string): string | undefined {
    return this.dirty.has(`${layer}|${key}`) ? undefined : this.layers[layer]?.versions[key]
  }

  /**
   * `reads` for a layer's chunk known to be at its saved `version` from something other than its tiles (its saved
   * picture): reading its tiles at that version later is no change. Null when that isn't what it is now.
   */
  readAt(layer: string, key: string, version: string): number | null {
    if (this.savedVersion(layer, key) !== version) return null
    const entry = `${layer}|${key}`
    if (this.countedAt.get(entry) !== version) this.count(entry, version)
    return this.reads(layer, key)
  }

  /** Counts a chunk as changed, now at the saved `version` (undefined: not saved, or its store keeps none). */
  private count(entry: string, version: string | undefined): void {
    this.readCounts.set(entry, (this.readCounts.get(entry) ?? 0) + 1)
    if (version === undefined) this.countedAt.delete(entry)
    else this.countedAt.set(entry, version)
  }

  private revise(layer: string): void {
    this.revisions.set(layer, (this.revisions.get(layer) ?? 0) + 1)
  }

  /** Changes whenever a layer's chunks change, by an edit or in the store; not when they are only loaded or dropped. */
  revision(layer: string): number {
    return this.revisions.get(layer) ?? 0
  }

  /** Changes only when which chunks the layers have can change (`kept`, `spaceChunks`): a stroke inside chunks already there leaves it. */
  get listRevision(): number {
    return this.listChanges
  }

  /** Changes whenever chunks are loaded or dropped. */
  get changes(): number {
    return this.version
  }

  /** Changes only when `held.map()` output can change (complete-map collision/cells chunks, edits, or refreshes), not on tile-only chunk streaming. */
  get mapVersion(): number {
    return this.mapChanges
  }

  /** Calls `changed` whenever chunks are loaded or dropped; returns how to stop. */
  listen(changed: () => void): () => void {
    this.listeners.add(changed)
    return () => this.listeners.delete(changed)
  }

  /** Calls `changed` with affected areas/layers so subscribers can skip off-screen tile updates. */
  listenChanges(changed: (ev: HeldChangeEvent) => void): () => void {
    this.changeListeners.add(changed)
    return () => this.changeListeners.delete(changed)
  }

  /** Calls `changed` only when `held.map()` (collision/cells/outline) changes — ignores tile-only background streaming. */
  listenMap(changed: () => void): () => void {
    this.mapListeners.add(changed)
    return () => this.mapListeners.delete(changed)
  }

  /** Calls `changed` only when chunks intersecting `area` in `space` change (or on refresh/edit). */
  listenIn(space: string, area: TileArea | null, changed: () => void): () => void {
    return this.listenChanges((ev) => {
      if (ev.full || area === null) {
        changed()
        return
      }
      for (const touched of ev.areas) {
        if (touched.space === space && areaShared(touched, area)) {
          changed()
          return
        }
      }
    })
  }

  private touched(ev: HeldChangeEvent = { areas: [], layers: new Set(), hasCollisionOrCells: true, full: true }): void {
    this.version++
    if (ev.full || ev.hasCollisionOrCells) {
      this.mapChanges++
      this.shown = null
    }
    for (const changed of [...this.listeners]) changed()
    if (this.changeListeners.size) for (const changed of [...this.changeListeners]) changed(ev)
    if ((ev.full || ev.hasCollisionOrCells) && this.mapListeners.size) for (const changed of [...this.mapListeners]) changed()
  }

  private isCollisionLayer(layerId: string): boolean {
    const p = this.placed.find((item) => item.layer.id === layerId)
    return Boolean(p && findMapLayerType(p.layer.kind)?.collision)
  }

  /** Per layer, the chunks (that it has) covering these map tile areas, but those `skip` leaves out. */
  private wanted(areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>()
    for (const p of this.placed) {
      const list = this.layers[p.layer.id]?.chunks ?? NO_CHUNKS
      const has = keptSet(list)
      const span = spanOf(list)
      const keys = out.get(p.layer.id) ?? new Set<string>()
      for (const area of areas) {
        if (area.space !== p.space || !span) continue
        for (const o of p.origins) {
          const own = areaShared(span, { column: area.column - o.left, row: area.row - o.top, columns: area.columns, rows: area.rows })
          if (!own) continue
          // Two islands far apart span far more chunks than they keep: whichever is fewer is walked.
          const over = Math.ceil(own.columns / COLLISION_CHUNK + 1) * Math.ceil(own.rows / COLLISION_CHUNK + 1)
          const reached = over > list.length ? list.filter((key) => chunkPart(own, key)) : chunkKeysOver(own).filter((key) => has.has(key))
          for (const key of reached) if (!skip(p.layer.id, key)) keys.add(key)
        }
      }
      out.set(p.layer.id, keys)
    }
    return out
  }

  /** Whether everything these map tile areas need (but what `skip` leaves out) is loaded. */
  holdsAll(areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP): boolean {
    for (const [id, keys] of this.wanted(areas, skip)) for (const key of keys) if (!this.parts.get(id)?.has(key)) return false
    return true
  }

  /** All chunk keys (`"cx,cy"`) that currently hold stored data in any layer of `spaceId`. */
  spaceChunks(spaceId: string): string[] {
    const keys = new Set<string>()
    for (const p of this.placed) {
      if (p.space !== spaceId) continue
      for (const key of this.layers[p.layer.id]?.chunks ?? NO_CHUNKS) keys.add(key)
    }
    return [...keys]
  }

  /**
   * Space-coordinate areas for every populated chunk in `spaceId` (respecting each layer's `offset` via `placedAt`),
   * excluding chunks filtered out by `skip`.
   */
  spaceChunkAreas(spaceId: string, skip: ChunkSkip = NO_SKIP): SpaceArea[] {
    const out: SpaceArea[] = []
    const seen = new Set<string>()
    for (const p of this.placed) {
      if (p.space !== spaceId) continue
      for (const key of this.layers[p.layer.id]?.chunks ?? NO_CHUNKS) {
        if (skip(p.layer.id, key)) continue
        for (const area of placedAt(p, key)) {
          const id = `${area.space}|${area.column},${area.row},${area.columns},${area.rows}`
          if (seen.has(id)) continue
          seen.add(id)
          out.push(area)
        }
      }
    }
    return out
  }

  /** The chunks (per layer) these map tile areas need that aren't held or being read. */
  private missingFor(areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP): Record<string, string[]> {
    const want: Record<string, string[]> = {}
    for (const [id, keys] of this.wanted(areas, skip)) {
      for (const key of keys) if (!this.parts.get(id)?.has(key) && !this.loading.has(`${id}|${key}`)) (want[id] ??= []).push(key)
    }
    return want
  }

  /** Keeps chunks read for `want`. */
  private store(want: Record<string, string[]>, got: Record<string, Record<string, unknown>>): void {
    const areas: SpaceArea[] = []
    const layers = new Set<string>()
    let hasCollisionOrCells = false
    for (const [id, keys] of Object.entries(want)) {
      const held = this.parts.get(id) ?? this.parts.set(id, new Map()).get(id)!
      layers.add(id)
      if (!hasCollisionOrCells && this.isCollisionLayer(id)) hasCollisionOrCells = true
      for (const key of keys) {
        const part = got[id]?.[key]
        if (part === undefined) throw new Error(`${this.outline.name} is missing chunk ${key} of layer ${id}.`)
        held.set(key, part)
        const version = this.layers[id]?.versions[key]
        if (version === undefined || this.countedAt.get(`${id}|${key}`) !== version) this.count(`${id}|${key}`, version)
        areas.push(...this.areasOf(id, key))
      }
    }
    this.touched({ areas, layers, hasCollisionOrCells, full: false })
  }

  /** Reads now, with `read` (where the store is at hand, as in the engine), the chunks these map tile areas need that aren't held. */
  needNow(areas: readonly SpaceArea[], read: (want: Record<string, string[]>) => Record<string, Record<string, unknown>>): void {
    const want = this.missingFor(areas)
    if (Object.keys(want).length) this.store(want, read(want))
  }

  /**
   * Loads the chunks these map tile areas need (but those `skip` leaves out) that aren't held yet, `HELD_READ_BATCH` at a
   * time (each kept as it comes), reported as work on the map unless `options.quiet` is set.
   */
  async need(areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP, options?: NeedOptions): Promise<void> {
    const waiting: Promise<void>[] = []
    for (const [id, keys] of this.wanted(areas, skip)) {
      for (const key of keys) {
        const pending = this.parts.get(id)?.has(key) ? undefined : this.loading.get(`${id}|${key}`)
        if (pending) waiting.push(pending)
      }
    }
    const want = this.missingFor(areas, skip)
    const total = chunkCount(want)
    if (total) {
      const work = options?.quiet
        ? null
        : (this.work?.start({ label: `Loading ${this.outline.name}`, area: 'maps', unit: 'chunks', total, subject: this.outline.id }) ?? null)
      const generation = this.generation
      const batchSize = Math.max(1, options?.batchSize ?? HELD_READ_BATCH)
      const parts = batchesOf(want, batchSize)
      const concurrency = options?.concurrency !== undefined ? Math.max(1, Math.floor(options.concurrency)) : parts.length
      const runBatch = async (part: Record<string, string[]>): Promise<void> => {
        try {
          const got = await this.fetch(part)
          if (generation !== this.generation) return
          this.store(part, got)
          work?.step(chunkCount(part))
        } finally {
          for (const [id, keys] of Object.entries(part)) for (const key of keys) this.loading.delete(`${id}|${key}`)
        }
      }
      if (concurrency >= parts.length) {
        const loads = parts.map((part) => {
          const load = runBatch(part)
          for (const [id, keys] of Object.entries(part)) for (const key of keys) this.loading.set(`${id}|${key}`, load)
          return load
        })
        waiting.push(
          Promise.all(loads).then(
            () => work?.end(),
            (err: unknown) => {
              work?.fail(err, true)
              throw err
            }
          )
        )
      } else {
        // Concurrency-capped background lane: register each batch in `loading` as it starts so concurrent foreground reads share it.
        let cursor = 0
        const worker = async () => {
          while (cursor < parts.length) {
            if (generation !== this.generation) return
            const part = parts[cursor++]
            // Skip any chunk that a higher-priority foreground read already fetched while this batch queued.
            const stillMissing: Record<string, string[]> = {}
            const activeWaits: Promise<void>[] = []
            for (const [id, keys] of Object.entries(part)) {
              for (const key of keys) {
                if (this.parts.get(id)?.has(key)) continue
                const inFlight = this.loading.get(`${id}|${key}`)
                if (inFlight) activeWaits.push(inFlight)
                else (stillMissing[id] ??= []).push(key)
              }
            }
            if (activeWaits.length) await Promise.all(activeWaits)
            if (!chunkCount(stillMissing)) continue
            const load = runBatch(stillMissing)
            for (const [id, keys] of Object.entries(stillMissing)) for (const key of keys) this.loading.set(`${id}|${key}`, load)
            await load
          }
        }
        const workers = Array.from({ length: Math.min(concurrency, parts.length) }, () => worker())
        waiting.push(
          Promise.all(workers).then(
            () => work?.end(),
            (err: unknown) => {
              work?.fail(err, true)
              throw err
            }
          )
        )
      }
    }
    await Promise.all(waiting)
    // The store changed while these were read: read what is still missing again, as it is now.
    if (!this.holdsAll(areas, skip)) await this.need(areas, skip, options)
  }

  /** Keeps these map tile areas (but what `skip` leaves out) held whatever else is let go (until `unpin`), and loads them. */
  async pin(name: string, areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP): Promise<void> {
    this.pinned.set(name, { areas, skip })
    await this.need(areas, skip)
  }

  /** Leaves out every chunk but layer `id`'s own (not those of the layers inside it): for reading what a complete map's generator made whole. */
  ownOnly(id: string): ChunkSkip {
    return (layerId) => layerId !== id
  }

  /** Lets pinned areas go with the rest. */
  unpin(name: string): void {
    this.pinned.delete(name)
  }

  /**
   * Keeps what one view of the map (`name`; several can look at it at once) needs: these map tile areas but what `skip`
   * leaves out, whatever else is let go, until it is dropped (`dropView`); and lets go of what no view nor pin needs.
   */
  keepView(name: string, areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP): void {
    this.views.set(name, { areas, skip })
    this.keep([])
  }

  /** A view no longer looks at the map: what only it needed is let go when anything is next let go. */
  dropView(name: string): void {
    if (this.views.delete(name)) this.keep([])
  }

  /** Lets go of every chunk not needed by these map tile areas (but what `skip` leaves out), `whole` (all of them), a view, or those pinned. */
  keep(areas: readonly SpaceArea[], skip: ChunkSkip = NO_SKIP, whole: readonly SpaceArea[] = []): void {
    const wanted = [this.wanted(areas, skip), this.wanted(whole), ...[...this.pinned.values(), ...this.views.values()].map((v) => this.wanted(v.areas, v.skip))]
    const droppedAreas: SpaceArea[] = []
    const droppedLayers = new Set<string>()
    let hasCollisionOrCells = false
    for (const [id, held] of this.parts) {
      for (const key of [...held.keys()]) {
        if (wanted.some((w) => w.get(id)?.has(key)) || this.dirty.has(`${id}|${key}`)) continue
        held.delete(key)
        droppedLayers.add(id)
        if (!hasCollisionOrCells && this.isCollisionLayer(id)) hasCollisionOrCells = true
        droppedAreas.push(...this.areasOf(id, key))
      }
    }
    if (!droppedLayers.size) return
    this.touched({ areas: droppedAreas, layers: droppedLayers, hasCollisionOrCells, full: false })
  }

  /** Whether a layer's chunk (its own key) can be read now: loaded, or one it doesn't have. */
  holds(layer: string, key: string): boolean {
    return Boolean(this.parts.get(layer)?.has(key)) || !this.keeps(layer, key)
  }

  /** Whether a layer keeps a chunk (its own key), held or not; found in a set made once per chunk list. */
  private keeps(layer: string, key: string): boolean {
    const list = this.layers[layer]?.chunks
    if (!list) return false
    return keptSet(list).has(key)
  }

  /** Whether a layer's tile (its own column and row) can be read now. */
  holdsTile(layer: string, column: number, row: number): boolean {
    return this.holds(layer, chunkKeyAt(column, row))
  }

  /**
   * Every grid of a layer of the map as held (one `joined` gave, or an edit of it), by name (`StoredChunks.grids`), each
   * knowing which of its chunks are held; none for a layer not kept by chunk. Put back with `withGrids`.
   */
  grids(layer: MapLayer): Record<string, ChunkGrid<number>> {
    const stored = findMapLayerType(layer.kind)?.stored
    return stored ? stored.grids(layer as unknown as Record<string, unknown>, (key) => this.holds(layer.id, key)) : {}
  }

  private part(layer: MapLayer, column: number, row: number): unknown {
    const key = chunkKeyAt(column, row)
    const part = this.parts.get(layer.id)?.get(key)
    if (part !== undefined) return part
    if (!this.keeps(layer.id, key)) return null
    throw new Error(`Chunk ${key} of ${layer.name} in ${this.outline.name} isn't loaded.`)
  }

  kept(layer: MapLayer): readonly string[] {
    return this.layers[layer.id]?.chunks ?? []
  }

  tile(layer: TileLayerData, column: number, row: number): number {
    const part = this.part(layer, column, row)
    if (!Array.isArray(part)) return 0
    const gid = part[chunkSlot(column, row)]
    return typeof gid === 'number' && gid > 0 ? Math.floor(gid) : 0
  }

  painted(layer: MapLayerData, column: number, row: number): number {
    const part = this.part(layer, column, row)
    const paint = isNode(part) && Array.isArray(part.collision) ? part.collision : null
    const n = paint ? paint[chunkSlot(column, row)] : 0
    return typeof n === 'number' && n >= 1 && n <= layer.collision.types.length ? Math.round(n) : 0
  }

  /** The space of a spot as held, to look at a spot whose chunk is held (pin it to keep it held): see `MapLook`. */
  around(spot: MapSpot): MapSpace {
    return mapSpace(this.map(), spot.layer)
  }

  /** The map with every complete map's held chunks of painted collision and cells put in (its tiles are read through `tile`). */
  map(): MapData {
    if (this.shown) return this.shown
    const fill = (list: readonly MapLayer[]): MapLayer[] =>
      list.map((layer) => {
        const kids = childLayers(layer)
        const filled = kids ? fill(kids) : null
        const info = this.layers[layer.id]
        const kept = info && findMapLayerType(layer.kind)?.collision
        const held = kept ? new Map(this.parts.get(layer.id) ?? []) : NO_PARTS
        // Made again only when its outline, its children or its held chunks changed.
        const last = this.shownLayers.get(layer.id)
        if (last && last.outline === layer && last.info === info && sameLayers(last.kids, filled) && samePartsHeld(last.parts, held)) return last.made
        const own = filled ? withChildren(layer, filled) : layer
        if (!kept) {
          if (filled) this.shownLayers.set(layer.id, { outline: layer, info, kids: filled, parts: held, made: own })
          return own
        }
        const collision: Node = {}
        const cells: Node = {}
        for (const [key, part] of held) {
          if (!isNode(part)) continue
          if (part.collision !== undefined) collision[key] = part.collision
          if (part.cells !== undefined) cells[key] = part.cells
        }
        const raw: Node = { ...(own as unknown as Node), layers: [], collision: { ...(own as MapLayerData).collision, chunks: collision } }
        if (isNode(info.cells) && Object.keys(cells).length) raw.cells = { ...info.cells, chunks: cells }
        else delete raw.cells
        const [clean] = cleanLayers([raw])
        const made = withChildren(clean, (own as MapLayerData).layers)
        this.shownLayers.set(layer.id, { outline: layer, info, kids: filled, parts: held, made })
        return made
      })
    this.shown = { ...this.outline, layers: fill(this.outline.layers) }
    return this.shown
  }

  /** What the store has, with the chunks edits added and emptied that aren't saved yet. */
  private withEdits(layers: OutlineLayers): OutlineLayers {
    const out = { ...layers }
    for (const entry of this.dirty) {
      const [id, key] = entry.split('|')
      const info = out[id] ?? { chunks: [], versions: {} }
      const has = new Set(info.chunks)
      if (this.parts.get(id)?.get(key) === null) has.delete(key)
      else has.add(key)
      out[id] = { ...info, chunks: [...has].sort() }
    }
    return out
  }

  /** Where (map tiles) a layer's chunk is read. */
  /** The map tile areas a layer's chunks (its own keys) cover, wherever the layer is placed: to hold them (`pin`). */
  chunkAreas(layer: string, keys: readonly string[]): SpaceArea[] {
    return keys.flatMap((key) => this.areasOf(layer, key))
  }

  private areasOf(id: string, key: string): SpaceArea[] {
    return this.placed.filter((p) => p.layer.id === id).flatMap((p) => placedAt(p, key))
  }

  /**
   * Where the chunks of `space` lie that trimming it to `area` changes (those cut through or past it): what to hold
   * before trimming it. The chunks wholly inside are never read.
   */
  trimReach(space: string, area: TileArea): SpaceArea[] {
    return this.placed
      .filter((p) => p.space === space)
      .flatMap((p) => (this.layers[p.layer.id]?.chunks ?? []).filter((key) => !chunkInside(area, key)).flatMap((key) => placedAt(p, key)))
  }

  /** Where the outermost chunks of `space`'s tile layers lie, each way: what to hold to find where its tiles end. */
  edgeReach(space: string): SpaceArea[] {
    return this.placed
      .filter((p) => p.space === space && p.layer.id !== space)
      .flatMap((p) => {
        const list = this.layers[p.layer.id]?.chunks ?? []
        const span = spanOf(list)
        if (!span) return []
        const right = span.column + span.columns - COLLISION_CHUNK
        const bottom = span.row + span.rows - COLLISION_CHUNK
        const outer = (key: string) => {
          const [column, row] = chunkCorner(key)
          return column === span.column || row === span.row || column === right || row === bottom
        }
        return list.filter(outer).flatMap((key) => placedAt(p, key))
      })
  }

  /** Whether its store has any chunk at all (a map not yet generated or baked has none). */
  get stocked(): boolean {
    return Object.values(this.layers).some((layer) => layer.chunks.length > 0)
  }

  /** Whether any complete map in it has cells (held or not). */
  get hasCells(): boolean {
    return [...this.cells.values()].some((cells) => cells !== undefined)
  }

  /** Whether there are edits not saved yet. */
  get edited(): boolean {
    return this.dirty.size > 0 || this.cellsEdited.size > 0
  }

  /**
   * The map `outline` (the map without its chunked parts, as an edit keeps it) whole, with every held chunk put in and
   * nothing where a chunk isn't held: what an editor's tools work on. Edit it, and give the result to `edit`.
   */
  joined(outline: MapData): MapData {
    const cached = this.whole
    if (cached && cached.outline === outline && cached.version === this.version) return cached.map
    const fill = (list: readonly MapLayer[]): MapLayer[] =>
      list.map((layer) => {
        const kids = childLayers(layer)
        const filled = kids ? fill(kids) : null
        const stored = findMapLayerType(layer.kind)?.stored
        const last = this.joinedLayers.get(layer.id)
        const same = last !== undefined && last.outline === layer
        if (!stored) {
          if (!filled) return layer
          if (same && sameLayers(last.kids, filled)) return last.made
          const made = withChildren(layer, filled)
          this.joinedLayers.set(layer.id, { outline: layer, cells: undefined, kids: filled, parts: NO_PARTS, made })
          return made
        }
        const now = new Map<string, unknown>()
        for (const [key, part] of this.parts.get(layer.id) ?? []) if (part !== null) now.set(key, part)
        const cells = this.cells.get(layer.id)
        // Not cleaned again: the outline is clean and every chunk was checked when it was saved, and a map held only in
        // part (cells with none of their chunks loaded yet, say) is not a whole map to check.
        const joined = same && last.cells === cells ? rejoined(last, now, filled, stored) : joinedAnew(layer, now, filled, cells, stored)
        const made = last && joined !== last.made ? keptParts(last.made, joined) : joined
        this.joinedLayers.set(layer.id, { outline: layer, cells, kids: filled, parts: now, made })
        if (!this.made.has(made)) this.made.set(made, { outline: layer, held: new Set(now.keys()) })
        return made
      })
    const layers = fill(outline.layers)
    // Nothing the map is made of changed (a chunk read or let go that it doesn't show, say): the same map.
    if (cached && cached.outline === outline && sameLayers(cached.map.layers, layers)) {
      this.whole = { ...cached, version: this.version }
      return cached.map
    }
    const map = { ...outline, layers }
    this.whole = { outline, version: this.version, map }
    return map
  }

  /**
   * Takes an edit an editor's tools made to `base` (a map `joined` gave): only the chunks that differ between them change,
   * and are held until saved (`takeEdit`). Returns the edited map's outline. Throws `ChunksNotHeld` (and changes nothing)
   * when the edit reaches chunks that weren't held in `base`, or changes what a layer's chunks mean (its cells' layout, say) while
   * any of its chunks wasn't: hold those (`need`) and make the edit again from a fresh `joined`.
   */
  edit(base: MapData, next: MapData): MapData {
    return this.plan(base, next).apply()
  }

  /**
   * An edit (as `edit` takes it) worked out but not made yet: its outline, what saving it with the edits not saved yet
   * would send (`takeEdit`), and `apply` to make it. Nothing changes until `apply`.
   */
  plan(base: MapData, next: MapData): { outline: MapData; edit: MapEdit; apply: () => MapData } {
    const before = layersById(base.layers)
    const changes: LayerChange[] = []
    const missing: SpaceArea[] = []
    const strip = (list: readonly MapLayer[]): MapLayer[] =>
      list.map((layer) => {
        const was = before.get(layer.id)
        const known = this.made.get(layer)
        if (known && was === layer) return known.outline
        const kids = childLayers(layer)
        const own = kids ? withChildren(layer, strip(kids)) : layer
        const stored = findMapLayerType(layer.kind)?.stored
        if (!stored) return own
        return this.stripLayer(own, was, known?.held, stored, changes, missing)
      })
    const layers = strip(next.layers)
    if (missing.length) throw new ChunksNotHeld(missing)
    const now = layersById(layers)
    const gone = [...before.keys()].filter((id) => !now.has(id) && this.layers[id])
    const outline = { ...next, layers }
    const pending = this.takeEdit(outline)
    for (const id of gone) delete pending.parts[id]
    for (const id of Object.keys(pending.cells)) if (!now.has(id)) delete pending.cells[id]
    for (const change of changes) {
      if (change.parts.size) pending.parts[change.id] = { ...(pending.parts[change.id] ?? {}), ...Object.fromEntries(change.parts) }
      if (change.info.cells === undefined) delete pending.cells[change.id]
      else pending.cells[change.id] = change.info.cells
    }
    const apply = () => {
      if (gone.length || changes.some((change) => !sameKeys(change.info.chunks, this.layers[change.id]?.chunks))) this.listChanges++
      for (const id of gone) {
        this.parts.delete(id)
        this.cells.delete(id)
        this.cellsEdited.delete(id)
        for (const entry of [...this.dirty]) if (entry.startsWith(id + '|')) this.dirty.delete(entry)
        const { [id]: _gone, ...rest } = this.layers
        this.layers = rest
      }
      for (const change of changes) {
        const held = this.parts.get(change.id) ?? this.parts.set(change.id, new Map()).get(change.id)!
        if (change.parts.size) this.revise(change.id)
        for (const [key, part] of change.parts) {
          held.set(key, part)
          this.dirty.add(`${change.id}|${key}`)
          this.count(`${change.id}|${key}`, undefined)
        }
        if (!samePart(change.info.cells, this.cells.get(change.id))) {
          if (change.info.cells === undefined) this.cells.delete(change.id)
          else this.cells.set(change.id, change.info.cells)
          this.cellsEdited.add(change.id)
        }
        this.layers = { ...this.layers, [change.id]: change.info }
      }
      this.current = outline
      this.placed = placedLayers(outline)
      this.shown = null
      this.touched()
      return outline
    }
    return { outline, edit: pending, apply }
  }

  /**
   * One layer kept by chunk of an edit, without its chunked parts; what changed in it from `was` (its layer before) goes
   * in `changes`. `knew`: when the layer is one `joined` made (an older map taken back, say), the chunks held then; it
   * says nothing of the others, which stay as they are.
   */
  private stripLayer(own: MapLayer, was: MapLayer | undefined, knew: ReadonlySet<string> | undefined, stored: StoredChunks, changes: LayerChange[], missing: SpaceArea[]): MapLayer {
    const id = own.id
    const { kept, chunks } = stored.split(own as unknown as Node)
    const { cells, ...outlineNode } = kept
    const base = was && findMapLayerType(was.kind)?.stored === stored ? stored.split(was as unknown as Node) : null
    const baseHeld = (was && this.made.get(was)?.held) ?? new Set(this.parts.get(id)?.keys() ?? [])
    const info = this.layers[id]
    const inStore = new Set(info?.chunks ?? [])
    // A new layer, or one whose chunks mean something else now (its cells laid out anew, say): every chunk it has now is
    // changed, and every other one it had goes, so all must be held.
    const anew = !base || !stored.sameChunking(base.kept, kept)
    if (anew && base) for (const key of inStore) if (!baseHeld.has(key) || (knew && !knew.has(key))) missing.push(...this.areasOf(id, key))
    const keys = anew ? new Set([...Object.keys(chunks), ...inStore, ...baseHeld]) : new Set([...Object.keys(chunks), ...Object.keys(base.chunks)])
    const parts = new Map<string, unknown>()
    const held = this.parts.get(id)
    for (const key of keys) {
      const part = chunks[key]
      if (!anew && knew && !knew.has(key) && part === undefined) continue
      if (!anew && samePart(part, base.chunks[key])) continue
      // Already so (an edit made from an older map, redone on a newer one).
      if (!anew && held?.has(key) && samePart(part ?? null, held.get(key))) continue
      // A chunk the edited layer was made with (`knew`) is a real one, even if `base` was made before it was read.
      if (!anew && part !== undefined && inStore.has(key) && !baseHeld.has(key) && !knew?.has(key)) {
        missing.push(...this.areasOf(id, key))
        continue
      }
      parts.set(key, part === undefined ? null : part)
    }
    const has = new Set(inStore)
    for (const [key, part] of parts) {
      if (part === null) has.delete(key)
      else has.add(key)
    }
    changes.push({ id, parts, info: { chunks: [...has].sort(), versions: info?.versions ?? {}, ...(cells === undefined ? {} : { cells }) } })
    return cleanOutline(outlineNode, childLayers(own))
  }

  /** The edits not saved yet, to save with the map's outline `map` (as `edit` returned it). Give it to `saved` once saved. */
  takeEdit(map: MapData): MapEdit {
    const parts: MapEdit['parts'] = {}
    for (const entry of this.dirty) {
      const [id, key] = entry.split('|')
      ;(parts[id] ??= {})[key] = this.parts.get(id)?.get(key) ?? null
    }
    return { map, cells: Object.fromEntries(this.cells), parts }
  }

  /**
   * An edit was saved: its chunks are no longer held only here (those edited again since stay so). `versions` is what the
   * store now calls each chunk it wrote, so a `refresh` telling of this very save lets go of nothing: only a chunk
   * something else changed since is read again.
   */
  saved(edit: MapEdit, versions: ChunkVersions): void {
    for (const [id, keys] of Object.entries(edit.parts)) {
      const info = this.layers[id]
      if (!info) continue
      const now = { ...info.versions }
      for (const key of Object.keys(keys)) {
        const version = versions[id]?.[key]
        if (version === undefined) delete now[key]
        else now[key] = version
      }
      this.layers = { ...this.layers, [id]: { ...info, versions: now } }
    }
    for (const [id, keys] of Object.entries(edit.parts)) {
      for (const [key, part] of Object.entries(keys)) {
        if ((this.parts.get(id)?.get(key) ?? null) !== part) continue
        this.dirty.delete(`${id}|${key}`)
        // What is drawn of it is this very save.
        const version = versions[id]?.[key]
        if (version !== undefined) this.countedAt.set(`${id}|${key}`, version)
      }
    }
    for (const id of [...this.cellsEdited]) if (this.cells.get(id) === edit.cells[id]) this.cellsEdited.delete(id)
  }
}
