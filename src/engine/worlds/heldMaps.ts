import { sightNav, type NavThingFlags } from '@shared/game/nav'
import { placeRegions, resolveRegionAt } from '@shared/game/zones'
import { PLACE_TYPE_KEY } from '@shared/world'
import { HeldMap, type SpaceArea, type WorldMapOutline } from '@shared/mapLayers'
import { mapSpace } from '@shared/mapLayers/completeMap'
import type { MapData, MapLook, MapSpace, MapSpot, WorldMapUse } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { gameCatalog } from '../../modules/game/characters'
import { noteFailure } from '../util/report'
import { WorldError, worlds, type WorldLayer } from './store'

/** One of a world's maps held a chunk at a time in the engine, its chunks read straight from the store as they are asked for. */
export class EngineHeldMap implements MapLook {
  readonly held: HeldMap

  /** `map` is the outline as it stands in play (`mapInPlay`), when it differs from the stored outline. */
  constructor(
    private readonly world: string,
    readonly stored: WorldMapOutline,
    map: MapData = stored.use.instance
  ) {
    this.held = new HeldMap(map, stored.layers, async (want) => this.chunks(want))
  }

  private chunks(want: Record<string, string[]>): Record<string, Record<string, unknown>> {
    return worlds.mapChunks(this.world, this.stored.use.map, want)
  }

  /** The map without its chunked parts. */
  get outline(): MapData {
    return this.held.outline
  }

  /** The space of `spot` with the chunk under it read in. */
  around(spot: MapSpot): MapSpace {
    this.read([this.tilesBetween(spot.layer, spot.at, spot.at)])
    return mapSpace(this.held.map(), spot.layer)
  }

  /** Reads the chunks these tile areas need that aren't held yet. */
  read(areas: readonly SpaceArea[]): void {
    this.held.needNow(areas, (want) => this.chunks(want))
  }

  /** Whether nothing blocks sight on a straight line from `a` to `b` in one space; only the chunks under the line's box are read. */
  inSight(thingFlags: NavThingFlags, space: string, a: Point, b: Point): boolean {
    const map = mapSpace(this.held.outline, space)
    const nav = sightNav(map, gameCatalog(), thingFlags, { reader: this.held })
    const box = this.tilesBetween(space, a, b)
    this.read([box])
    nav.hold(nav.chunksIn(box))
    return nav.grid.clear(a, b)
  }

  /** The tile area a box between two points of one space covers. */
  tilesBetween(space: string, a: Point, b: Point): SpaceArea {
    const { tile } = this.held.outline
    const c0 = Math.floor(Math.min(a.x, b.x) / Math.max(1, tile.w))
    const r0 = Math.floor(Math.min(a.y, b.y) / Math.max(1, tile.h))
    const c1 = Math.floor(Math.max(a.x, b.x) / Math.max(1, tile.w))
    const r1 = Math.floor(Math.max(a.y, b.y) / Math.max(1, tile.h))
    return { space, column: c0, row: r0, columns: c1 - c0 + 1, rows: r1 - r0 + 1 }
  }
}

/** A world's maps as the engine reads them in play: each map's outline, looked at a chunk at a time. */
export class WorldMapsInPlay {
  readonly outlines: WorldMapOutline[]
  readonly uses: WorldMapUse[]
  private readonly looks = new Map<string, EngineHeldMap>()

  /** Throws when one of the world's maps can't be read; `geography` reads what it can instead. */
  constructor(
    private readonly world: string,
    outlines: WorldMapOutline[] = worlds.mapOutlineList(world)
  ) {
    this.outlines = outlines
    this.uses = this.outlines.map((o) => o.use)
  }

  /** The world's maps that can be read, for working out its geography; the ones that can't are noted in Problems. */
  static geography(world: string): WorldMapsInPlay {
    const { outlines, errors } = worlds.mapOutlines(world, false)
    if (errors.length) noteFailure(new WorldError(errors.join('\n')), 'maps', 'Incomplete geography for ' + world)
    return new WorldMapsInPlay(world, outlines)
  }

  /** One map, looked at a chunk at a time; null when the world has no such map. */
  look(map: string): EngineHeldMap | null {
    const had = this.looks.get(map)
    if (had) return had
    const stored = this.outlines.find((o) => o.use.map === map)
    if (!stored) return null
    const made = new EngineHeldMap(this.world, stored)
    this.looks.set(map, made)
    return made
  }

  /** The Region everyone standing on these maps is in, by actor; only the chunks they stand on are read. */
  standingRegions(): Record<string, string | null> {
    const out: Record<string, string | null> = {}
    for (const use of this.uses) {
      for (const [actor, standing] of Object.entries(use.stand)) out[actor] = resolveRegionAt(standing, use, undefined, undefined, null, this.lookOf(use))
    }
    return out
  }

  /** The Region each of the world's places is in (from the cell under its outermost entrance); only those chunks are read. */
  placeRegions(layer: WorldLayer): Record<string, string | null> {
    return placeRegions(worlds.entities(this.world, PLACE_TYPE_KEY, true, layer), this.uses, this.lookOf)
  }

  /** How one of these maps is looked at, for `placeRegions`. */
  readonly lookOf = (use: WorldMapUse): MapLook => {
    const look = this.look(use.map)
    if (!look) throw new WorldError(`${use.map} is not one of the maps of ${this.world}.`)
    return look
  }
}
