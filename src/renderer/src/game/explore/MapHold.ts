import { findPath, MapNav, NAV_READ_BATCH, walkingNav, type NavSummary, type NavThingFlags } from '@shared/game/nav'
import type { Catalog, GameEntity } from '@shared/game/core'
import { areaShared, COLLISION_CHUNK, collisionLayersIn, tilesInView, VIEW_PIECE, type ChunkSkip, type HeldMap, type SpaceArea } from '@shared/mapLayers'
import { chunkOf } from '@shared/mapLayers/chunk'
import { completeMapOf, mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import type { MapSpace } from '@shared/maps'
import type { Bounds, Point } from '@shared/shapes'
import { PLAY_WORK_AREA } from '@shared/game/playWork'
import { windowWork } from '../../store/work'

const sameArea = (a: SpaceArea, b: SpaceArea): boolean => a.space === b.space && a.column === b.column && a.row === b.row && a.columns === b.columns && a.rows === b.rows

/** What a walking grid is made for: the space as shown, the game, and who walks. */
interface NavFor {
  map: MapSpace
  catalog: Catalog
  walker: unknown
  flags: NavThingFlags
}

/**
 * What one space (map layer) of a map held in chunks keeps in use while it is played: the chunks on screen and around the party (and those
 * within `ring` × `VIEW_PIECE` tiles of each) and those along the walk being taken. It loads them, lets the rest go, and keeps the walking grid holding the same chunks; routes cross
 * the chunks it doesn't hold through the map's summary, worked out once a few rows of chunks at a time.
 */
export class MapHold {
  private nav: MapNav | null = null
  private navFor: NavFor | null = null
  private summary: NavSummary | null = null
  private summing: Promise<NavSummary> | null = null
  private view: SpaceArea | null = null
  /** Far out, the chunks on screen drawn from their pictures, which need not be held. */
  private viewSkip: ChunkSkip | undefined = undefined
  private walking: SpaceArea[] = []
  /** The chunks around the party, held wherever the view is. */
  private party: SpaceArea[] = []
  /** Where the party stands, kept to work its chunks out again when the ring changes. */
  private partyAt: readonly Point[] = []
  /** How far around the view and the party chunks are held too, in `VIEW_PIECE`s. */
  private ring = 1
  /** What was last shown, to show it again with another ring. */
  private looked: { area: Bounds; skip?: ChunkSkip } | null = null
  private reading: SpaceArea[] = []
  /** Areas being loaded right now, kept while they are (so letting go of others never drops them half way). */
  private loading = new Set<SpaceArea[]>()
  /** The walking grid being made, so two asks never make two. */
  private making: Promise<MapNav> | null = null
  /** Counts route summaries begun, so one begun before the stored map changed starts again. */
  private summaryRuns = 0

  constructor(
    readonly held: HeldMap,
    /** The space played: the id of its map layer. */
    readonly space: string,
    /** Told whenever chunks were loaded or let go, so what is drawn can follow. */
    private readonly changed: () => void,
    /** Told when chunks that changed in the store could not be read again. */
    private readonly failed: (err: unknown) => void
  ) {
    held.listenRefresh((areas) => this.storeChanged(areas))
  }

  /** Chunks changed in the store (they were let go): the walking grid works those of this space out again, and those in use are read again. */
  private storeChanged(changed: SpaceArea[]): void {
    // Its map layer is gone: whatever plays it goes to another space, which has a hold of its own.
    if (!mapSpaces(this.held.outline).some((l) => l.id === this.space)) return
    const areas = changed.filter((a) => a.space === this.space)
    // The map may have grown or been cut back: what is in view and around the party is worked out inside it as it is now.
    if (this.view && this.looked) this.view = this.viewOf(this.looked.area)
    this.party = this.partyAreas()
    if (!areas.length) {
      this.reload()
      return
    }
    const nav = this.nav
    const was = this.navFor
    if (!nav || !was) {
      // Routes still being worked out (or not yet asked for) start again from the map as it is now.
      this.summary = null
      this.summing = null
      this.summaryRuns++
      return
    }
    const map = mapSpace(this.held.outline, this.space)
    if (collisionLayersIn(map.layers).length !== collisionLayersIn(was.map.layers).length) {
      this.nav = null
      this.navFor = null
      this.summary = null
      this.summing = null
      this.summaryRuns++
      return
    }
    nav.drop(areas.flatMap((a) => nav.chunksIn(a)))
    for (const area of areas) nav.repaint(map, was.flags, area)
    this.navFor = { ...was, map }
    this.reload()
  }

  /** Reads again what is in use and not held: far out, only the chunks on screen not drawn from their pictures. */
  private reload(): void {
    const loading = this.view && this.viewSkip ? Promise.all([this.look(this.looked!.area, this.viewSkip), this.load(this.inUseWhole())]) : this.load(this.inUse())
    loading.then(() => this.release()).catch(this.failed)
  }

  /** A tile area grown out to whole chunks, inside the space; no tiles when it lies outside. */
  private chunkArea(column: number, row: number, columns: number, rows: number): SpaceArea {
    const c0 = Math.floor(column / COLLISION_CHUNK) * COLLISION_CHUNK
    const r0 = Math.floor(row / COLLISION_CHUNK) * COLLISION_CHUNK
    const c1 = Math.ceil((column + columns) / COLLISION_CHUNK) * COLLISION_CHUNK
    const r1 = Math.ceil((row + rows) / COLLISION_CHUNK) * COLLISION_CHUNK
    const inside = areaShared({ column: c0, row: r0, columns: c1 - c0, rows: r1 - r0 }, completeMapOf(this.held.outline, this.space).area)
    return { space: this.space, ...(inside ?? { column: c0, row: r0, columns: 0, rows: 0 }) }
  }

  /** The tiles of a chunk of the walking grid (`chunkNumber`). */
  private chunkAreaOf(chunk: number): SpaceArea {
    const [cx, cy] = chunkOf(chunk)
    return this.chunkArea(cx * COLLISION_CHUNK, cy * COLLISION_CHUNK, 1, 1)
  }

  /** The chunks a part of the map on screen (map pixels) needs, with the ring around it. */
  private viewOf(area: Bounds): SpaceArea {
    const { column, row, columns, rows } = tilesInView(area, this.held.outline.tile)
    const around = this.ring * VIEW_PIECE
    return this.chunkArea(column - around, row - around, columns + 2 * around, rows + 2 * around)
  }

  /** The chunks around where the party stands, with the ring around each. */
  private partyAreas(): SpaceArea[] {
    const { tile } = this.held.outline
    const around = this.ring * VIEW_PIECE
    return this.partyAt.map((p) => this.chunkArea(Math.floor(p.x / tile.w) - around, Math.floor(p.y / tile.h) - around, 2 * around + 1, 2 * around + 1))
  }

  /** Areas in use but the view: each needs all its chunks. */
  private inUseWhole(): SpaceArea[] {
    return [...this.walking, ...this.party, ...this.reading, ...[...this.loading].flat()]
  }

  private inUse(): SpaceArea[] {
    return [...(this.view ? [this.view] : []), ...this.inUseWhole()]
  }

  /** Lets go of every chunk not in use, in the held map and in the walking grid. */
  private release(): void {
    const areas = this.inUse()
    this.held.keep(this.view ? [this.view] : [], this.viewSkip, this.inUseWhole())
    if (this.nav) {
      const keep = new Set(areas.flatMap((a) => this.nav!.chunksIn(a)))
      this.nav.drop(this.nav.grid.heldChunks().filter((c) => !keep.has(c)))
    }
  }

  /** Loads what these areas need and holds them in the walking grid. */
  private async load(areas: SpaceArea[]): Promise<void> {
    this.loading.add(areas)
    try {
      if (!this.held.holdsAll(areas)) {
        await this.held.need(areas)
        this.changed()
      }
      this.nav?.hold(areas.flatMap((a) => this.nav!.chunksIn(a)))
    } finally {
      this.loading.delete(areas)
    }
  }

  /**
   * Shows the part of the map in `area` (map pixels): its chunks, and one chunk around them, are loaded and the rest let
   * go. Far out, `skip` names the chunks drawn from their pictures: they are not held, and the view is left out of the
   * walking grid (routes still read what they cross).
   */
  async look(area: Bounds, skip?: ChunkSkip): Promise<void> {
    this.looked = { area, skip }
    const view = this.viewOf(area)
    this.view = view
    this.viewSkip = skip
    if (skip) {
      if (!this.held.holdsAll([view], skip)) {
        await this.held.need([view], skip)
        this.changed()
      }
    } else await this.load([view])
    this.release()
  }

  /**
   * What routing needs of the map, worked out once by reading the chunks something is kept in, `NAV_READ_BATCH` at a
   * time (each batch let go once worked out); every other chunk is worked out when a route reaches it. Reported as Play
   * work on the map, in chunks.
   */
  private summarize(map: MapSpace, catalog: Catalog, flags: NavThingFlags): Promise<NavSummary> {
    this.summing ??= this.readSummary(map, catalog, flags)
    return this.summing
  }

  /** `summarize`'s reading, reported as Play work; started again from the map as it is now when the store changes part way. */
  private async readSummary(map: MapSpace, catalog: Catalog, flags: NavThingFlags): Promise<NavSummary> {
    const run = ++this.summaryRuns
    const nav = new MapNav(map, catalog, flags, () => null, false, { reader: this.held })
    // A failure is thrown on to whoever asked for the routes, which routes it; the work only shows it failed.
    const read = await windowWork.run(
      { label: `Learning the roads of ${map.name}`, area: PLAY_WORK_AREA, unit: 'chunks', total: nav.missing().length, subject: map.id },
      async (work) => {
        while (!nav.ready) {
          const batch = nav.missing().slice(0, NAV_READ_BATCH)
          this.reading = batch.map((c) => this.chunkAreaOf(c))
          await this.held.need(this.reading)
          if (run !== this.summaryRuns) return false
          nav.hold(batch)
          nav.drop(batch)
          this.release()
          work.step(batch.length)
        }
        return true
      },
      true
    )
    if (!read) return this.summarize(mapSpace(this.held.outline, this.space), catalog, flags)
    this.reading = []
    this.release()
    this.summary = nav.summary()
    return this.summary
  }

  /** The walking grid for the space as shown and who walks, with every route known; reads what it needs first. */
  async walkingNav(map: MapSpace, catalog: Catalog, flags: NavThingFlags, walker: GameEntity | undefined, walkerKey: unknown): Promise<MapNav> {
    while (this.making) await Promise.allSettled([this.making])
    const making = this.makeNav(map, catalog, flags, walker, walkerKey)
    this.making = making
    try {
      return await making
    } finally {
      if (this.making === making) this.making = null
    }
  }

  private async makeNav(map: MapSpace, catalog: Catalog, flags: NavThingFlags, walker: GameEntity | undefined, walkerKey: unknown): Promise<MapNav> {
    if (!this.summary) await this.summarize(map, catalog, flags)
    const was = this.navFor
    if (!this.nav || !was || was.catalog !== catalog || was.walker !== walkerKey) {
      if (this.nav?.ready) this.summary = this.nav.summary()
      this.nav = walkingNav(map, catalog, flags, walker, { reader: this.held, summary: this.summary! })
      this.navFor = { map, catalog, walker: walkerKey, flags }
      await this.load(this.inUse())
    } else if (was.map !== map || JSON.stringify(was.flags) !== JSON.stringify(flags)) {
      this.nav.update(map, flags)
      this.navFor = { ...was, map, flags }
    }
    const nav = this.nav
    while (!nav.ready) {
      await this.load(nav.missing().slice(0, NAV_READ_BATCH).map((c) => this.chunkAreaOf(c)))
      this.release()
    }
    this.release()
    return nav
  }

  /** The walking grid as it stands, for reading the ground under a walk in progress; null before one is made. */
  get current(): MapNav | null {
    return this.nav
  }

  /** A walk from `from` to `to`: the chunks along it are loaded and kept until `endWalk`. Null when no route joins them. */
  async route(nav: MapNav, from: Point, to: Point): Promise<Point[] | null> {
    const { tile } = this.held.outline
    const ends = [from, to].map((p) => this.chunkArea(Math.floor(p.x / tile.w) - 1, Math.floor(p.y / tile.h) - 1, 3, 3))
    this.walking = ends
    await this.load(ends)
    const chunks = nav.routeChunks(from, to)
    if (!chunks) return null
    this.walking = [...ends, ...chunks.map((c) => this.chunkAreaOf(c))]
    await this.load(this.walking)
    this.release()
    return findPath(nav.grid, from, to)
  }

  /** Whether a point is open ground on the walking grid; its chunk is read for the check and let go after, unless in use. */
  async openAt(nav: MapNav, point: Point): Promise<boolean> {
    const { tile } = this.held.outline
    await this.load([this.chunkArea(Math.floor(point.x / tile.w), Math.floor(point.y / tile.h), 1, 1)])
    const open = nav.grid.open(...nav.grid.cellOf(point))
    this.release()
    return open
  }

  /** Holds the chunks within `ring` `VIEW_PIECE`s around the view and the party from now on (the setting changed); what falls outside is let go. */
  setRing(ring: number): void {
    const next = Math.max(0, Math.floor(ring))
    if (next === this.ring) return
    this.ring = next
    this.party = []
    this.around(this.partyAt).catch(this.failed)
    if (this.looked) this.look(this.looked.area, this.looked.skip).catch(this.failed)
  }

  /** Holds the chunks around where the party stands, with the ring around each; those around where it stood go. */
  async around(points: readonly Point[]): Promise<void> {
    this.partyAt = points
    const areas = this.partyAreas()
    const same = areas.length === this.party.length && areas.every((a, i) => sameArea(a, this.party[i]))
    if (same) return
    this.party = areas
    await this.load(areas)
    this.release()
  }

  /** The walk is over: the chunks along it are let go (those on screen stay). */
  endWalk(): void {
    this.walking = []
    this.release()
  }
}
