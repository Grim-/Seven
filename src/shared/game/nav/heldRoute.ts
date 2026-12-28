import type { HeldMap, SpaceArea } from '../../mapLayers'
import { mapSpace } from '../../mapLayers/completeMap'
import type { WorkHandle } from '../../work'
import type { Point } from '../../shapes'
import type { Catalog, GameEntity } from '../core'
import { walkingNav } from './build'
import { findPath } from './path'
import { NAV_READ_BATCH, type MapNav, type NavThingFlags } from './mapNav'

/** A map held a chunk at a time whose chunks can be read straight away (as the engine reads them from its store). */
export interface ReadableHeldMap {
  readonly held: HeldMap
  /** Reads the chunks these tile areas need that aren't held yet. */
  read(areas: readonly SpaceArea[]): void
}

/** Grid chunks of a walking grid as the tile areas they cover in its space. */
export const spaceChunks = (nav: MapNav, space: string, chunks: readonly number[]): SpaceArea[] =>
  chunks.flatMap((chunk) => {
    const tiles = nav.grid.chunkTiles(chunk)
    return tiles ? [{ space, column: tiles.column, row: tiles.row, columns: tiles.columns, rows: tiles.rows }] : []
  })

/**
 * The walk from `from` to `to` in one space (`space`) of a held map: its routes are learned from the chunks something is kept in, `NAV_READ_BATCH`
 * at a time (each batch let go once worked out; every other chunk is worked out from the layers when reached), then only
 * the chunks the walk crosses are read for its tiles, and all are let go after (reported on `work`, in chunks). Null when
 * no route joins them.
 */
export function routeOnHeld(look: ReadableHeldMap, catalog: Catalog, thingFlags: NavThingFlags, walker: GameEntity | undefined, space: string, from: Point, to: Point, work: WorkHandle | null = null): Point[] | null {
  const map = mapSpace(look.held.outline, space)
  const nav = walkingNav(map, catalog, thingFlags, walker, { reader: look.held })
  let counted = nav.missing().length
  work?.phase('Learning the roads')
  work?.total(counted)
  while (!nav.ready) {
    const batch = nav.missing().slice(0, NAV_READ_BATCH)
    look.read(spaceChunks(nav, space, batch))
    nav.hold(batch)
    nav.drop(batch)
    look.held.keep([])
    work?.step(batch.length)
  }
  const ends = [from, to].flatMap((p) => nav.chunksIn({ column: Math.floor(p.x / Math.max(1, map.tile.w)) - 1, row: Math.floor(p.y / Math.max(1, map.tile.h)) - 1, columns: 3, rows: 3 }))
  work?.phase('Reading the road ahead')
  counted += ends.length
  work?.total(counted)
  look.read(spaceChunks(nav, space, ends))
  work?.step(ends.length)
  nav.hold(ends)
  const crossed = nav.routeChunks(from, to)
  if (crossed) {
    counted += crossed.length
    work?.total(counted)
    look.read(spaceChunks(nav, space, crossed))
    work?.step(crossed.length)
    nav.hold(crossed)
  }
  const path = crossed ? findPath(nav.grid, from, to) : null
  look.held.keep([])
  return path
}
