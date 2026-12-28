import type { Point } from '../../shapes'
import type { MapSpace } from '../../maps'
import type { LayerReader } from '../../mapLayers'
import type { Catalog } from '../core/catalog'
import type { GameEntity } from '../core/GameEntity'
import { canCross } from '../rules/crossing'
import type { NavGrid } from './grid'
import { MapNav, type NavSummary, type NavThingFlags } from './mapNav'

/**
 * Where someone can walk, kept in step with the map (`MapNav.repaint`). Passable collision clears what is under it;
 * any other type blocks, unless `walker` is given and the type's Cross when holds for it. Tiles cost their type's move cost.
 * A map read in chunks gives how its tiles are read and its summary, and holds only the chunks given to `hold`.
 */
export function walkingNav(map: MapSpace, catalog: Catalog, thingFlags: NavThingFlags = {}, walker?: GameEntity, held?: { reader: LayerReader; summary?: NavSummary }): MapNav {
  return new MapNav(map, catalog, thingFlags, (type) => (type.passage === 'passable' ? false : walker ? canCross(walker, type.id) !== true : true), true, held)
}

/** Where someone can walk on the map as it stands (see `walkingNav`). */
export function buildNavGrid(map: MapSpace, catalog: Catalog, thingFlags: NavThingFlags = {}, walker?: GameEntity): NavGrid {
  return walkingNav(map, catalog, thingFlags, walker).grid
}

/** Where line of sight stops: collision whose type blocks sight. A map read in chunks gives how its tiles are read, and holds only the chunks given to `hold`. */
export function sightNav(map: MapSpace, catalog: Catalog, thingFlags: NavThingFlags = {}, held?: { reader: LayerReader }): MapNav {
  return new MapNav(map, catalog, thingFlags, (type) => (type.blocksSight ? true : null), false, held)
}

/** What routing needs of a whole map (see `NavSummary`), with these object flags, so it can be walked while held in chunks. */
export function navSummary(map: MapSpace, catalog: Catalog, thingFlags: NavThingFlags = {}): NavSummary {
  return new MapNav(map, catalog, thingFlags, () => null, false).summary()
}

/** Converts Euclidean pixel distance between two map points to in-world feet. */
export function pointsDistanceFeet(a: Point, b: Point, tileWidth: number, tileFeet: number): number {
  return (Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, tileWidth)) * Math.max(1, tileFeet)
}
