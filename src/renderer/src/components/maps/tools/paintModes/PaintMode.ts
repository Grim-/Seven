import type { ReactNode } from 'react'
import type { RegisteredExtension } from '@shared/extensions/registry'
import type { PaintBrushOptions, PaintModeHost, PaintTarget } from './PaintTarget'

/** Where a paint mode works: what it paints onto, the brush, and the brush's footprint along a line. */
export interface PaintSpot {
  target: PaintTarget
  brush: PaintBrushOptions
  /** The tiles the brush covers dragged from one tile to another (its shape, size, falloff and density). */
  footprint: (c0: number, r0: number, c1: number, r1: number) => number[]
}

/** A tile a drag started or reached. */
export interface PaintTile {
  col: number
  row: number
}

/**
 * One way a painting tool puts things down (Brush, Line, Rect, Fill, Pick, Stamp): its own class in its own file in
 * `paintModes/defs/`, registered with `registerPaintMode(new MyMode())`. A mode says how it looks in the mode picker,
 * which brush settings it uses, what it would paint under the pointer and what a click or a drag does, through the
 * tool's `PaintTarget` only, so it works for terrain, collision and any other target. A mode with `click` works in one
 * click; any other is dragged, painting `span` as it goes (`live`) or once let go.
 */
export abstract class PaintMode implements RegisteredExtension {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly picture: ReactNode
  /** How it is used, in a few words (its tooltip). */
  abstract readonly hint: string
  readonly order: number = 100
  /** Its key while its tool is on: its keybind id within the tool, and its default key. */
  readonly keybind?: { id: string; key: string; overridesAny?: boolean }
  /** It paints the brush's footprint, so the brush's shape, size, falloff and density apply (and are shown) in it. */
  readonly shaped: boolean = false
  /** It uses `brush.size` (e.g. wall thickness on hollow shapes) even when `shaped` is false. */
  readonly sized: boolean = false
  /** Label shown on the `Size` scrub control when `shaped` or `sized` is true. */
  readonly sizeLabel: string = 'Size'
  /** It paints as the drag goes, one undo step for the stroke; otherwise it paints its span when let go. */
  readonly live: boolean = false
  /** It accumulates a freehand dragged polygon trail (`trailSpan`) instead of a 2-corner `(start, to)` span. */
  readonly freehand: boolean = false
  /** While dragged it outlines the span's bounds. */
  readonly outlines: boolean = false
  /** Its cursor's look (theme classes); the brush's own when left out. */
  readonly cursorClass?: string

  /** Whether it can paint onto this target at all (Stamp needs one that takes stamps). */
  suits(_target: PaintModeHost): boolean {
    return true
  }

  /** Whether it has what it paints with (an erasing stroke needs nothing). */
  holding(target: PaintTarget): boolean {
    return target.holding()
  }

  /** Optional per-stroke tile filter captured at `pointerdown` before any live tile mutation (used by Replace mode). */
  strokeFilter(_target: PaintTarget, _origin: PaintTile): ((tile: number) => boolean) | null {
    return null
  }

  /** What one click at a tile would paint, shown under the pointer before clicking. */
  abstract hover(spot: PaintSpot, at: PaintTile): number[]

  /** How many rows of tiles its `sample` needs to show the brush as it is set. */
  sampleRows(brush: PaintBrushOptions): number {
    return Math.max(9, this.shaped ? brush.size + 6 : this.sized ? brush.size * 3 + 4 : 0)
  }

  /** What it paints on a small patch (the target's `area`), for the picture of the brush in its tool's panel: one click, a curving stroke when it paints as dragged, or a drag across it. */
  sample(spot: PaintSpot): number[] {
    const { area } = spot.target
    if (this.live) {
      const edge = Math.ceil(this.cursorSize(spot.brush) / 2) + 1
      const swing = Math.max(0, area.rows / 2 - edge)
      const at = (step: number): PaintTile => ({
        col: Math.round(area.column + edge + (step / 12) * (area.columns - 1 - edge * 2)),
        row: Math.round(area.row + (area.rows - 1) / 2 - Math.sin((step / 12) * Math.PI * 2) * swing)
      })
      const tiles = new Set<number>()
      for (let step = 0; step < 12; step++) {
        const from = at(step)
        const to = at(step + 1)
        for (const tile of spot.footprint(from.col, from.row, to.col, to.row)) tiles.add(tile)
      }
      return [...tiles]
    }
    if (this.click) return this.hover(spot, { col: area.column + Math.floor(area.columns / 2), row: area.row + Math.floor(area.rows / 2) })
    const gap = Math.ceil(this.cursorSize(spot.brush) / 2) + 1
    return this.span(
      spot,
      { col: area.column + gap, row: area.row + area.rows - 1 - gap },
      { col: area.column + area.columns - 1 - gap, row: area.row + gap }
    )
  }

  /** The badge beside the pointer while hovering, given how many tiles would change. */
  hoverBadge(_target: PaintTarget, _changes: number): string | undefined {
    return undefined
  }

  /** Its cursor box hides (what it places draws itself). */
  hidesCursor(_target: PaintTarget): boolean {
    return false
  }

  /** Its cursor's size in tiles. */
  cursorSize(brush: PaintBrushOptions): number {
    return this.shaped ? brush.size : 1
  }

  /** A one-click mode's click; `erase` paints nothing where it paints. Left out for a dragged mode. */
  click?(spot: PaintSpot, at: PaintTile, erase: boolean): void

  /** The tiles a drag covers: from the last tile to this one for a `live` mode, from its start otherwise. */
  span(spot: PaintSpot, from: PaintTile, to: PaintTile): number[] {
    return spot.footprint(from.col, from.row, to.col, to.row)
  }

  /** The tiles a `freehand` mode covers from its dragged polygon trail. */
  trailSpan(_spot: PaintSpot, _trail: readonly PaintTile[]): number[] {
    return []
  }

  /** The badge beside the pointer while dragging a `freehand` loop. */
  trailBadge(_trail: readonly PaintTile[], _tileCount: number): string | undefined {
    return undefined
  }

  /** The badge beside the pointer while dragging from `start` to `to`, `touched` tiles so far in a live stroke. */
  spanBadge(_start: PaintTile, _to: PaintTile, _touched: number): string | undefined {
    return undefined
  }

  /** What picking it in the mode picker does besides selecting it (Stamp opens the generator when it holds no stamp). */
  picked(_target: PaintModeHost): void {}

  /** Its own settings, shown after the brush's; none by default. */
  controls(_target: PaintModeHost): ReactNode {
    return null
  }

  /** A short mark beside its settings about what it holds (Stamp's stamp); none by default. */
  note(_target: PaintModeHost): string | null {
    return null
  }
}
