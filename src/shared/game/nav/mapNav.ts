import { placedKey } from '../../effects'
import { notFound } from '../../errors'
import { mapObjects, resolveObjectState, spaceArea, type MapSpace, type MapLayer, type MapLayerData, type ObjectLayerData } from '../../maps'
import { COLLISION_CHUNK, collisionLayersIn, collisionTypeReader, wholeLayers, type LayerReader, type TileArea, type TypeAt } from '../../mapLayers'
import { areaHolds, sameArea } from '../../mapLayers/area'
import { chunkCorner, chunkKey, chunkKeysOver, chunkNumber, chunkNumberAt, chunkOf, chunkPart, chunkSlot } from '../../mapLayers/chunk'
import { tileLayersIn } from '../../mapLayers/tileLayers'
import type { Point } from '../../shapes'
import type { Catalog, CollisionTypeDef } from '../core/catalog'
import { footprintTiles } from '../mapObjectFootprint'
import { NavGrid, NO_ZONE } from './grid'
import { Heap } from './heap'

/** Per placed object (its `placedKey`), the flags its states read. */
export type NavThingFlags = Record<string, Record<string, string | number | boolean>>

/** What a collision type is to this grid: true blocks, false clears, null leaves the tile as it is. */
export type NavVerdict = (type: CollisionTypeDef) => boolean | null

/** One zone of a grid chunk: connected tiles under the same collision layer with the same type, and where they are. */
export interface NavZone {
  zone: number
  /** The collision layer it is on (its place in `collisionLayersIn`), −1 where no layer covers the map. */
  layer: number
  /** Its collision type, '' for none. */
  type: string
  /** The sums of its tiles' columns and rows, and how many tiles it has. */
  x: number
  y: number
  tiles: number
}

/**
 * A grid chunk's zones, the pairs of them that touch inside it, and the zone of each tile along its edges (its top and
 * bottom rows left to right, its left and right columns top to bottom): two chunks side by side are joined by their
 * edges alone, so each chunk's summary is worked out from that chunk and nothing else.
 */
export interface NavChunkSummary {
  zones: NavZone[]
  touching: [number, number][]
  top: number[]
  bottom: number[]
  left: number[]
  right: number[]
}

/** A placed object as routing last read it: its collision and the tiles it covers (`sign`), and the grid chunks those tiles are in. */
export interface NavObject {
  sign: string
  chunks: number[]
}

/**
 * What routing needs of a map, kept small so a map can be routed across without holding its tiles: the zones of every
 * grid chunk something is kept in (by `"<chunk column>,<chunk row>"`), and the placed objects they were worked out with
 * (by id). A chunk nothing is kept in is worked out when a route reaches it, without reading anything.
 */
export interface NavSummary {
  objects: Record<string, NavObject>
  chunks: Record<string, NavChunkSummary>
}

interface NavLayer {
  readonly layer: MapLayerData
  readonly left: number
  readonly top: number
}

/** A held chunk's labels: each label's layer and type, at label − 1. */
interface ChunkLabels {
  layer: number[]
  type: string[]
}

/** A zone as a place to route through: its centre (tiles), what crossing it costs, and whether it is open. */
interface ZonePlace {
  x: number
  y: number
  cost: number
  open: boolean
}

/** How many chunks are read at once while a held map's routes are worked out (each batch let go once it is). */
export const NAV_READ_BATCH = 4

const LABELS_PER_CHUNK = COLLISION_CHUNK * COLLISION_CHUNK + 1

const chunkOfZone = (zone: number) => Math.floor(zone / LABELS_PER_CHUNK)

/** The pairs of zones facing each other along two chunks' shared edge (`own` this side, `other` that side, tile by tile). */
const edgePairs = (own: readonly number[], other: readonly number[]): [number, number][] => own.map((zone, i) => [zone, other[i]])

const objectCollision = (obj: ObjectLayerData, flags: Record<string, string | number | boolean>): string => {
  const state = resolveObjectState(obj, flags)
  return obj.visible && state.visible ? state.collision : ''
}

/** The grid chunks under every object that changed between two readings of them (where they were and where they are). */
function objectChanges(before: ReadonlyMap<string, NavObject>, after: ReadonlyMap<string, NavObject>): Set<number> {
  const out = new Set<number>()
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const was = before.get(id)
    const now = after.get(id)
    if (was?.sign === now?.sign) continue
    for (const c of was?.chunks ?? []) out.add(c)
    for (const c of now?.chunks ?? []) out.add(c)
  }
  return out
}

/** Union-find over zones. */
class ZoneJoins {
  private readonly parent = new Map<number, number>()

  find(id: number): number {
    let root = id
    while ((this.parent.get(root) ?? root) !== root) root = this.parent.get(root) as number
    let at = id
    while (at !== root) {
      const next = this.parent.get(at) as number
      this.parent.set(at, root)
      at = next
    }
    return root
  }

  join(a: number, b: number): void {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent.set(Math.max(ra, rb), Math.min(ra, rb))
  }
}

/**
 * A map's walking (or sight) grid kept in step with the map, held one chunk at a time: each tile's move cost and zone,
 * and the zones as a graph a route crosses first. Only the chunks something is kept in need reading: their summaries
 * are worked out once they are held (or come from a saved `NavSummary`), and every other chunk is worked out when a
 * route or a hold reaches it, from the map's layers alone. Nothing here grows with the map's size.
 */
export class MapNav {
  readonly grid: NavGrid
  private layers: NavLayer[] = []
  private verdicts = new Map<string, boolean | null>()
  private labels = new Map<number, ChunkLabels>()
  /** Summaries worked out here, for chunks that changed since the saved summary (or every kept chunk of a map read whole). */
  private own = new Map<number, NavChunkSummary>()
  /** Summaries of chunks nothing is kept in, worked out when reached; let go whenever the map changes. */
  private plain = new Map<number, NavChunkSummary>()
  /** Kept chunks whose summary must be worked out again, once they are held. */
  private stale = new Set<number>()
  /** The grid chunks something is kept in: a layer's tiles or painted collision, or a placed object. */
  private kept = new Set<number>()
  /** Zones joined across the chunks whose summaries are known (kept, held or reached). */
  private joins: ZoneJoins | null = null
  /** Each zone's neighbours, by chunk, worked out when a route reaches it. */
  private nearby = new Map<number, Map<number, Set<number>>>()
  /** The lowest move cost of open ground, once worked out (`lowestCost`). */
  private low: number | null = null
  private readonly saved: NavSummary | null
  private reader: LayerReader
  private objects = new Map<string, NavObject>()
  /** Per grid chunk, the collision type placed objects give its tiles (by tile index in the chunk); later objects win. */
  private outside = new Map<number, Map<number, string>>()

  constructor(
    private map: MapSpace,
    private readonly catalog: Catalog,
    private thingFlags: NavThingFlags,
    private readonly verdict: NavVerdict,
    /** Whether tiles take their type's move cost (walking does; sight doesn't). */
    private readonly costs: boolean,
    /**
     * For a map read in chunks: how its layers' tiles are read, and its summary when known. Without one, each kept
     * chunk's summary is worked out as it is held (`missing` says which). A map read whole leaves this out.
     */
    held?: { reader: LayerReader; summary?: NavSummary }
  ) {
    this.grid = new NavGrid(spaceArea(map), map.tile)
    this.grid.rootOf = (zone) => this.zoneJoins().find(zone)
    this.grid.route = (from, to) => this.route(from, to)
    // A chunk nothing is kept in is held as soon as anything reads it: its tiles are worked out from the layers alone.
    this.grid.reach = (chunk) => this.reach(chunk)
    this.reader = held?.reader ?? wholeLayers
    this.saved = held?.summary ?? null
    this.layers = this.layersOf(map)
    this.objects = this.objectsOf(map, thingFlags)
    this.kept = this.keptChunks()
    if (held?.summary) {
      this.changed(objectChanges(new Map(Object.entries(held.summary.objects)), this.objects))
    } else if (held) {
      for (const chunk of this.kept) this.stale.add(chunk)
    } else {
      for (const chunk of this.kept) this.stale.add(chunk)
      this.paintChunks([...this.kept])
      this.settle()
    }
  }

  /** Whether every kept chunk's summary is worked out, so routes can be found. */
  get ready(): boolean {
    return this.stale.size === 0
  }

  private layersOf(map: MapSpace): NavLayer[] {
    return collisionLayersIn(map.layers).map((layer) => ({
      layer,
      left: Math.round(layer.offset.x / Math.max(1, map.tile.w)),
      top: Math.round(layer.offset.y / Math.max(1, map.tile.h))
    }))
  }

  /** The grid chunks a layer's own chunks lie over, the layer `left`, `top` tiles into the grid. */
  private chunksUnder(layer: MapLayer, area: TileArea, left: number, top: number, out: Set<number>): void {
    for (const key of this.reader.kept(layer)) {
      const chunk = chunkPart(area, key)
      if (chunk) for (const c of this.chunksIn({ column: chunk.column + left, row: chunk.row + top, columns: chunk.columns, rows: chunk.rows })) out.add(c)
    }
  }

  /** The grid chunks something is kept in: each collision layer's painted collision and its tile layers' tiles, and the placed objects. */
  private keptChunks(): Set<number> {
    const out = new Set<number>()
    for (const { layer, left, top } of this.layers) {
      this.chunksUnder(layer, layer.area, left, top, out)
      for (const tiles of tileLayersIn(layer.layers)) this.chunksUnder(tiles, layer.area, left, top, out)
    }
    for (const chunk of this.outside.keys()) out.add(chunk)
    return out
  }

  /** A grid chunk's key. */
  chunkKey(chunk: number): string {
    return chunkKey(...chunkOf(chunk))
  }

  /** The grid chunks a tile area (map tiles) covers. */
  chunksIn(area: TileArea): number[] {
    return chunkKeysOver(area, this.grid.area).map((key) => chunkNumberAt(...chunkCorner(key)))
  }

  /** Whether a grid chunk has something kept in it, so its tiles must be read before it is held; any other is held without reading. */
  keeps(chunk: number): boolean {
    return this.kept.has(chunk)
  }

  /** Holds a chunk nothing is kept in, when the grid reads it; false for one something is kept in (it must be held first). */
  private reach(chunk: number): boolean {
    if (this.kept.has(chunk)) return false
    this.paintChunk(chunk, this.layers.map((l) => collisionTypeReader(this.map, l.layer, this.thingFlags, this.reader)))
    // Its zones join those beside it the next time joined zones are asked for.
    this.joins = null
    return true
  }

  /** Holds these chunks (the tiles of those something is kept in must be readable now), working out any summaries waiting on them. */
  hold(chunks: number[]): void {
    this.paintChunks(chunks.filter((c) => !this.grid.holds(c)))
    this.settle()
  }

  /** Lets go of these chunks' tiles; what routing needs of them stays. */
  drop(chunks: number[]): void {
    for (const chunk of chunks) {
      this.grid.dropChunk(chunk)
      this.labels.delete(chunk)
    }
  }

  /** The kept chunks that must be held before every summary is up to date (none for a map read whole). */
  missing(): number[] {
    return [...this.stale].filter((c) => !this.grid.holds(c))
  }

  /**
   * After tiles, painted collision or a placed object (moved, or its state changed) changed inside `area` (map tiles):
   * repaints the grid there and works the routes out again around it, nothing else. A map that grew or was cut back is
   * covered as it is now, its other chunks left as they are. A map whose layers changed is a new MapNav.
   */
  repaint(map: MapSpace, thingFlags: NavThingFlags, area: TileArea): void {
    this.map = map
    this.thingFlags = thingFlags
    const fresh = this.layersOf(map)
    if (fresh.length !== this.layers.length) throw new Error(`${map.name} gained or lost a map layer; make a new walking grid for it.`)
    this.layers = fresh
    const edges = this.cover(spaceArea(map))
    const objects = this.objectsOf(map, thingFlags)
    const chunks = objectChanges(this.objects, objects)
    this.objects = objects
    for (const chunk of [...edges, ...this.chunksIn(area)]) chunks.add(chunk)
    const had = this.kept
    this.kept = this.keptChunks()
    for (const chunk of this.kept) if (!had.has(chunk)) chunks.add(chunk)
    for (const chunk of chunks) if (!this.grid.chunkTiles(chunk)) chunks.delete(chunk)
    this.changed(chunks)
  }

  /**
   * Covers the space's area as it is now: chunks no longer in it are forgotten, and those it now covers more or less of
   * (along an edge that moved) are returned, to be worked out again. Every other chunk, and every zone's number, stays.
   */
  private cover(area: TileArea): number[] {
    const was = this.grid.area
    if (sameArea(was, area)) return []
    const known = new Set([...this.kept, ...this.plain.keys(), ...this.own.keys(), ...this.grid.heldChunks()])
    this.grid.cover(area)
    // The ways between chunks change with the edge even where no chunk does.
    this.invalidate()
    return [...known].filter((chunk) => {
      const now = this.grid.chunkTiles(chunk)
      if (!now) {
        this.drop([chunk])
        this.own.delete(chunk)
        this.plain.delete(chunk)
        this.stale.delete(chunk)
        return false
      }
      const before = chunkPart(was, this.chunkKey(chunk))
      return !before || !sameArea(before, now)
    })
  }

  /**
   * After the map's placed objects changed (moved, shown or hidden, a door opened, a wall fell): repaints only the chunks
   * under the objects whose collision or tiles changed. A map whose layers changed is a new MapNav.
   */
  update(map: MapSpace, thingFlags: NavThingFlags): void {
    if (this.layersOf(map).length !== this.layers.length) throw new Error(`${map.name} gained or lost a map layer; make a new walking grid for it.`)
    this.repaint(map, thingFlags, { column: 0, row: 0, columns: 0, rows: 0 })
  }

  /** After placed objects' flags changed: see `update`. */
  withFlags(thingFlags: NavThingFlags): void {
    this.update(this.map, thingFlags)
  }

  /**
   * Each placed object's collision with these flags and the tiles it covers, and the chunks those are in;
   * and per grid chunk, the type each object gives the tiles it covers (`outside`).
   */
  private objectsOf(map: MapSpace, thingFlags: NavThingFlags): Map<string, NavObject> {
    const out = new Map<string, NavObject>()
    const outside = new Map<number, Map<number, string>>()
    for (const obj of mapObjects(map.layers)) {
      const type = objectCollision(obj, thingFlags[placedKey({ map: map.id, id: obj.id })] ?? {})
      if (!type) continue
      const tiles: number[] = []
      const chunks = new Set<number>()
      footprintTiles(map, obj, (c, r) => {
        if (!this.grid.inside(c, r)) return
        tiles.push(c, r)
        const chunk = this.grid.chunkAt(c, r)
        chunks.add(chunk)
        const own = outside.get(chunk) ?? outside.set(chunk, new Map()).get(chunk)!
        own.set(chunkSlot(c, r), type)
      })
      out.set(obj.id, { sign: `${type}|${tiles.join(',')}`, chunks: [...chunks] })
    }
    this.outside = outside
    return out
  }

  /** Chunks whose tiles changed: repainted where held, and their summaries worked out again. */
  private changed(chunks: Set<number>): void {
    if (!chunks.size) return
    this.plain.clear()
    this.paintChunks([...chunks].filter((c) => this.grid.holds(c)))
    for (const chunk of chunks) {
      this.own.delete(chunk)
      this.stale.add(chunk)
    }
    this.settle()
  }

  /** Works out the summary of every stale chunk that is held, or that nothing is kept in (painted for it alone, then let go). */
  private settle(): void {
    for (const chunk of [...this.stale]) {
      if (this.grid.holds(chunk)) this.own.set(chunk, this.summarize(chunk))
      else if (!this.kept.has(chunk)) {
        this.own.delete(chunk)
        this.plain.set(chunk, this.paintedFor(chunk))
      } else continue
      this.stale.delete(chunk)
    }
    this.invalidate()
  }

  /** What routing knew of the zones goes, to be worked out again from the summaries as they are now. */
  private invalidate(): void {
    this.joins = null
    this.nearby.clear()
    this.low = null
  }

  /** The collision type of the ground at a tile ('' for none): the topmost layer covering it, as walking reads it. */
  groundAt(column: number, row: number): string {
    const zone = this.grid.storedZone(column, row)
    if (zone === NO_ZONE) return ''
    const labels = this.labels.get(this.grid.chunkAt(column, row))
    const label = (zone % LABELS_PER_CHUNK) - 1
    return labels && labels.layer[label] >= 0 ? labels.type[label] : ''
  }

  private typeOf(id: string, what: string): CollisionTypeDef {
    const type = this.catalog.collisionType(id)
    if (!type) throw notFound(new Error(`${what} has collision type "${id}", which the game doesn't have.`))
    return type
  }

  private verdictOf(type: CollisionTypeDef): boolean | null {
    if (!this.verdicts.has(type.id)) this.verdicts.set(type.id, this.verdict(type))
    return this.verdicts.get(type.id) ?? null
  }

  private paintChunks(chunks: number[]): void {
    if (!chunks.length) return
    const readers: TypeAt[] = this.layers.map((l) => collisionTypeReader(this.map, l.layer, this.thingFlags, this.reader))
    for (const chunk of chunks) this.paintChunk(chunk, readers)
    this.invalidate()
  }

  /** The summary of a chunk not held, painted for it alone and let go after (only a chunk nothing is kept in, which reads nothing). */
  private paintedFor(chunk: number): NavChunkSummary {
    this.paintChunk(
      chunk,
      this.layers.map((l) => collisionTypeReader(this.map, l.layer, this.thingFlags, this.reader))
    )
    const summary = this.summarize(chunk)
    this.drop([chunk])
    return summary
  }

  /** A grid chunk's tiles on the map. */
  private tilesOf(chunk: number): TileArea {
    const tiles = this.grid.chunkTiles(chunk)
    if (!tiles) throw new Error(`Chunk ${this.chunkKey(chunk)} lies outside ${this.map.name}.`)
    return tiles
  }

  /** Labels one chunk's tiles by zone (connected tiles of one layer and type) and fills its blocking, cost and zones. */
  private paintChunk(chunk: number, readers: TypeAt[]): void {
    const grid = this.grid
    const { column: c0, row: r0, columns: w, rows: h } = this.tilesOf(chunk)
    const outside = this.outside.get(chunk)
    const layerOf = new Int32Array(w * h)
    const typeOf: string[] = new Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = c0 + x
        const r = r0 + y
        let layer = -1
        let type = outside?.get(chunkSlot(c, r)) ?? ''
        for (let i = this.layers.length - 1; i >= 0; i--) {
          const l = this.layers[i]
          const lc = c - l.left
          const lr = r - l.top
          if (!areaHolds(l.layer.area, lc, lr)) continue
          layer = i
          type = readers[i](lc, lr)
          break
        }
        layerOf[y * w + x] = layer
        typeOf[y * w + x] = type
      }
    }
    const label = new Int32Array(w * h)
    const labels: ChunkLabels = { layer: [], type: [] }
    const stack: number[] = []
    for (let start = 0; start < w * h; start++) {
      if (label[start]) continue
      labels.layer.push(layerOf[start])
      labels.type.push(typeOf[start])
      const n = labels.layer.length
      label[start] = n
      stack.push(start)
      while (stack.length) {
        const at = stack.pop() as number
        const x = at % w
        const near = [x > 0 ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at >= w ? at - w : -1, at + w < w * h ? at + w : -1]
        for (const m of near) {
          if (m < 0 || label[m] || layerOf[m] !== layerOf[start] || typeOf[m] !== typeOf[start]) continue
          label[m] = n
          stack.push(m)
        }
      }
    }
    const tiles = grid.holdChunk(chunk)
    const kinds = labels.type.map((id, i) => {
      const what = labels.layer[i] >= 0 ? `Ground on ${this.layers[labels.layer[i]].layer.name} in ${this.map.name}` : `Something placed on ${this.map.name}`
      const type = id ? this.typeOf(id, what) : null
      return { blocked: type && this.verdictOf(type) === true ? 1 : 0, cost: this.costs && type && labels.layer[i] >= 0 ? type.moveCost : 1 }
    })
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = label[y * w + x]
        const i = chunkSlot(c0 + x, r0 + y)
        tiles.blocked[i] = kinds[n - 1].blocked
        tiles.cost[i] = kinds[n - 1].cost
        tiles.zone[i] = chunk * LABELS_PER_CHUNK + n
      }
    }
    this.labels.set(chunk, labels)
  }

  /** A held chunk's zones, the zones touching inside it, and the zones along its edges. */
  private summarize(chunk: number): NavChunkSummary {
    const grid = this.grid
    const labels = this.labels.get(chunk)
    if (!labels) throw new Error(`Chunk ${this.chunkKey(chunk)} of ${this.map.name} isn't held.`)
    const { column: c0, row: r0, columns, rows } = this.tilesOf(chunk)
    const c1 = c0 + columns
    const r1 = r0 + rows
    const zones: NavZone[] = labels.layer.map((layer, i) => ({ zone: chunk * LABELS_PER_CHUNK + i + 1, layer, type: labels.type[i], x: 0, y: 0, tiles: 0 }))
    const touching: [number, number][] = []
    const seen = new Set<string>()
    const touch = (a: number, b: number) => {
      if (a === b) return
      const key = a < b ? `${a},${b}` : `${b},${a}`
      if (seen.has(key)) return
      seen.add(key)
      touching.push([a, b])
    }
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const z = grid.storedZone(c, r)
        const zone = zones[(z % LABELS_PER_CHUNK) - 1]
        zone.x += c
        zone.y += r
        zone.tiles++
        if (c + 1 < c1) touch(z, grid.storedZone(c + 1, r))
        if (r + 1 < r1) touch(z, grid.storedZone(c, r + 1))
      }
    }
    const across = (row: number) => Array.from({ length: c1 - c0 }, (_, i) => grid.storedZone(c0 + i, row))
    const down = (column: number) => Array.from({ length: r1 - r0 }, (_, i) => grid.storedZone(column, r0 + i))
    return { zones, touching, top: across(r0), bottom: across(r1 - 1), left: down(c0), right: down(c1 - 1) }
  }

  /** Every kept chunk's summary as it stands now, with the objects as they are (once every one is worked out). */
  summary(): NavSummary {
    if (this.stale.size) throw new Error(`${this.map.name} still has chunks to read before its routes are known.`)
    const chunks: Record<string, NavChunkSummary> = {}
    for (const chunk of this.kept) chunks[this.chunkKey(chunk)] = this.summaryOf(chunk)
    return { objects: Object.fromEntries(this.objects), chunks }
  }

  /** A chunk's summary: worked out here, saved, or (for a chunk nothing is kept in) worked out now. */
  private summaryOf(chunk: number): NavChunkSummary {
    const own = this.own.get(chunk)
    if (own) return own
    if (this.kept.has(chunk)) {
      const saved = this.saved?.chunks[this.chunkKey(chunk)]
      if (!saved) throw new Error(`${this.map.name} has no routes for chunk ${this.chunkKey(chunk)}.`)
      return saved
    }
    const known = this.plain.get(chunk)
    if (known) return known
    const made = this.grid.holds(chunk) ? this.summarize(chunk) : this.paintedFor(chunk)
    this.plain.set(chunk, made)
    return made
  }

  /** The summaries known without working any out: every kept chunk's worked out or saved, and those of the chunks held or reached. */
  private knownChunks(): Set<number> {
    const known = new Set([...this.plain.keys(), ...this.grid.heldChunks()])
    for (const chunk of this.kept) if (this.own.has(chunk) || (!this.stale.has(chunk) && this.saved?.chunks[this.chunkKey(chunk)])) known.add(chunk)
    return known
  }

  /** The chunks beside a chunk, one each way (null past the grid's edge). */
  private besides(chunk: number): { left: number | null; right: number | null; above: number | null; below: number | null } {
    const [cx, cy] = chunkOf(chunk)
    const at = (x: number, y: number) => (chunkPart(this.grid.area, chunkKey(x, y)) ? chunkNumber(x, y) : null)
    return { left: at(cx - 1, cy), right: at(cx + 1, cy), above: at(cx, cy - 1), below: at(cx, cy + 1) }
  }

  /** The zones of each zone's layer and type joined across the chunks whose summaries are known. */
  private zoneJoins(): ZoneJoins {
    if (this.joins) return this.joins
    const joins = new ZoneJoins()
    const known = this.knownChunks()
    for (const chunk of known) {
      const here = this.summaryOf(chunk)
      const { right, below } = this.besides(chunk)
      const join = (pairs: [number, number][], there: NavChunkSummary) => {
        for (const [a, b] of pairs) {
          const za = here.zones[(a % LABELS_PER_CHUNK) - 1]
          const zb = there.zones[(b % LABELS_PER_CHUNK) - 1]
          if (za && zb && za.layer === zb.layer && za.type === zb.type) joins.join(a, b)
        }
      }
      if (right !== null && known.has(right)) join(edgePairs(here.right, this.summaryOf(right).left), this.summaryOf(right))
      if (below !== null && known.has(below)) join(edgePairs(here.bottom, this.summaryOf(below).top), this.summaryOf(below))
    }
    this.joins = joins
    return joins
  }

  /** A zone as a place to route through. */
  private place(zone: number): ZonePlace | null {
    const info = this.summaryOf(chunkOfZone(zone)).zones[(zone % LABELS_PER_CHUNK) - 1]
    if (!info) return null
    const what = info.layer >= 0 ? `Ground on ${this.layers[info.layer]?.layer.name ?? 'a layer'} in ${this.map.name}` : `Something placed on ${this.map.name}`
    const type = info.type ? this.typeOf(info.type, what) : null
    return { x: info.x / info.tiles, y: info.y / info.tiles, cost: this.costs && type && info.layer >= 0 ? type.moveCost : 1, open: !(type && this.verdictOf(type) === true) }
  }

  /** The zones touching each zone of a chunk, inside it and across its four edges (its neighbours worked out when needed). */
  private nearOf(chunk: number): Map<number, Set<number>> {
    const known = this.nearby.get(chunk)
    if (known) return known
    const near = new Map<number, Set<number>>()
    const add = (a: number, b: number) => (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b)
    const here = this.summaryOf(chunk)
    for (const [a, b] of here.touching) {
      add(a, b)
      add(b, a)
    }
    const { left, right, above, below } = this.besides(chunk)
    if (right !== null) for (const [a, b] of edgePairs(here.right, this.summaryOf(right).left)) add(a, b)
    if (below !== null) for (const [a, b] of edgePairs(here.bottom, this.summaryOf(below).top)) add(a, b)
    if (left !== null) for (const [a, b] of edgePairs(here.left, this.summaryOf(left).right)) add(a, b)
    if (above !== null) for (const [a, b] of edgePairs(here.top, this.summaryOf(above).bottom)) add(a, b)
    this.nearby.set(chunk, near)
    return near
  }

  /** The lowest move cost of any open ground: the kept chunks' zones, and plain ground (1); worked out once per change. */
  private lowestCost(): number {
    if (this.low !== null) return this.low
    let low = 1
    for (const chunk of this.kept) {
      for (const zone of this.summaryOf(chunk).zones) {
        const place = this.place(zone.zone)
        if (place?.open) low = Math.min(low, place.cost)
      }
    }
    this.low = low
    return low
  }

  /**
   * The zones (as stored on tiles, one chunk each) a route from zone `from` to zone `to` crosses, both included; null
   * when no open tiles join them. Each zone's neighbours are worked out as the route reaches it.
   */
  private route(from: number, to: number): Set<number> | null {
    if (from === to) return new Set([from])
    const goal = this.place(to)
    const start = this.place(from)
    if (!goal || !start) return null
    const { w, h } = this.grid.cell
    const far = (a: ZonePlace, b: ZonePlace) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h)
    this.grid.minCost = this.lowestCost()
    const low = Math.max(0, this.grid.minCost)
    const places = new Map<number, ZonePlace>([
      [from, start],
      [to, goal]
    ])
    const placeOf = (zone: number) => {
      let known = places.get(zone)
      if (known === undefined) {
        const made = this.place(zone)
        if (!made) return null
        places.set(zone, made)
        known = made
      }
      return known
    }
    const cost = new Map<number, number>([[from, 0]])
    const back = new Map<number, number>()
    const done = new Set<number>()
    const heap = new Heap()
    heap.push(from, far(start, goal) * low)
    while (heap.size) {
      const at = heap.pop()
      if (done.has(at)) continue
      if (at === to) break
      done.add(at)
      const here = placeOf(at)!
      for (const next of this.nearOf(chunkOfZone(at)).get(at) ?? []) {
        if (done.has(next)) continue
        const there = placeOf(next)
        if (!there?.open || !here.open) continue
        const step = (cost.get(at) ?? Infinity) + far(here, there) * ((here.cost + there.cost) / 2)
        if (step >= (cost.get(next) ?? Infinity)) continue
        cost.set(next, step)
        back.set(next, at)
        heap.push(next, step + far(there, goal) * low)
      }
    }
    if (!cost.has(to)) return null
    const crossed = new Set<number>()
    for (let z: number | undefined = to; z !== undefined; z = back.get(z)) crossed.add(z)
    return crossed
  }

  /**
   * The chunks a walk from `from` to `to` crosses, to hold before finding its tiles: the zones' route, from the nearest
   * open tiles to both ends (their chunks must be held). Null when no route joins them.
   */
  routeChunks(from: Point, to: Point): number[] | null {
    const grid = this.grid
    const start = grid.nearestOpen(...grid.cellOf(from))
    const goal = grid.nearestOpen(...grid.cellOf(to))
    if (!start || !goal) return null
    const crossed = this.route(grid.storedZone(...start), grid.storedZone(...goal))
    if (!crossed) return null
    return [...new Set([...crossed].map(chunkOfZone))]
  }
}
