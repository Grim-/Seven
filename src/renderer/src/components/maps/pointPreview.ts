import { useSyncExternalStore } from 'react'
import type { Catalog } from '@shared/game/core/catalog'
import { walkingNav } from '@shared/game/nav/build'
import { spaceChunks } from '@shared/game/nav/heldRoute'
import type { MapNav } from '@shared/game/nav/mapNav'
import type { HeldMap, TileArea } from '@shared/mapLayers'
import { mapBounds, type MapSpace } from '@shared/maps'
import { boundsHold, type Bounds, type Point } from '@shared/shapes'
import { failed } from '../../lib/notify'

/** Follows a preview's ground as it is read: how many reads so far (none for no preview). */
export function usePreviewReads(preview: PointPreview | null | undefined): number {
  return useSyncExternalStore(
    (changed) => preview?.listen(changed) ?? (() => undefined),
    () => preview?.reads ?? 0
  )
}

/**
 * Where a point can be put in one space of a map held a chunk at a time: on the map and on open ground. The ground under a point is
 * read when it is first asked about (it is not open until then); listeners are told once it is read.
 */
export class PointPreview {
  /** The map's box. */
  readonly area: Bounds
  private readonly nav: MapNav
  private readonly reading = new Set<number>()
  private count = 0
  private readonly listeners = new Set<() => void>()

  constructor(
    /** The space as shown (its layers as the place in view has them), its chunks read from `held`. */
    readonly map: MapSpace,
    readonly held: HeldMap,
    catalog: Catalog
  ) {
    this.area = mapBounds(map)
    this.nav = walkingNav(map, catalog, {}, undefined, { reader: held })
  }

  valid(p: Point): boolean {
    if (!boundsHold(this.area, p)) return false
    const [c, r] = this.nav.grid.cellOf(p)
    const chunk = this.nav.grid.chunkAt(c, r)
    if (this.nav.grid.holds(chunk)) return this.nav.grid.open(c, r)
    this.read(chunk)
    return false
  }

  /** Reads the ground in this map tile area (what isn't read yet). */
  see(view: TileArea): void {
    for (const chunk of this.nav.chunksIn(view)) if (!this.nav.grid.holds(chunk)) this.read(chunk)
  }

  /** Calls `changed` each time more ground is read; returns how to stop. */
  listen(changed: () => void): () => void {
    this.listeners.add(changed)
    return () => this.listeners.delete(changed)
  }

  /** How often ground was read, to draw it again when it is. */
  get reads(): number {
    return this.count
  }

  /** The ground read so far that can't be stood on, as an SVG path in map pixels. */
  blockedPath(): string {
    const grid = this.nav.grid
    const path: string[] = []
    for (const chunk of grid.heldChunks()) {
      const tiles = grid.chunkTiles(chunk)
      if (!tiles) continue
      for (let row = tiles.row; row < tiles.row + tiles.rows; row++) {
        for (let col = tiles.column; col < tiles.column + tiles.columns; col++) {
          if (!grid.open(col, row)) path.push('M' + col * grid.cell.w + ' ' + row * grid.cell.h + 'h' + grid.cell.w + 'v' + grid.cell.h + 'h-' + grid.cell.w + 'Z')
        }
      }
    }
    return path.join('')
  }

  private read(chunk: number): void {
    if (this.reading.has(chunk)) return
    this.reading.add(chunk)
    // Defer the chunk fetch off the current render tick so WorkTracker updates never fire during React render.
    queueMicrotask(() => {
      this.held
        .need(spaceChunks(this.nav, this.map.space, [chunk]))
        .then(() => {
          this.nav.hold([chunk])
          this.count++
          for (const told of [...this.listeners]) told()
        })
        .catch(failed('Could not read the ground there'))
        .finally(() => this.reading.delete(chunk))
    })
  }
}
