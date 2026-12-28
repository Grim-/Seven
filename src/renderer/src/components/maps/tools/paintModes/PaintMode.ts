import type { ReactNode } from 'react'
import type { RegisteredExtension } from '@shared/extensions/registry'
import type { PaintBrushOptions, PaintTarget } from './PaintTarget'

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
  /** It paints as the drag goes, one undo step for the stroke; otherwise it paints its span when let go. */
  readonly live: boolean = false
  /** While dragged it outlines the span's bounds. */
  readonly outlines: boolean = false
  /** Its cursor's look (theme classes); the brush's own when left out. */
  readonly cursorClass?: string

  /** Whether it can paint onto this target at all (Stamp needs one that takes stamps). */
  suits(_target: PaintTarget): boolean {
    return true
  }

  /** Whether it has what it paints with (an erasing stroke needs nothing). */
  holding(target: PaintTarget): boolean {
    return target.holding()
  }

  /** What one click at a tile would paint, shown under the pointer before clicking. */
  abstract hover(spot: PaintSpot, at: PaintTile): number[]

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

  /** The badge beside the pointer while dragging from `start` to `to`, `touched` tiles so far in a live stroke. */
  spanBadge(_start: PaintTile, _to: PaintTile, _touched: number): string | undefined {
    return undefined
  }

  /** What picking it in the mode picker does besides selecting it (Stamp opens the generator when it holds no stamp). */
  picked(_target: PaintTarget): void {}

  /** Its own settings, shown after the brush's; none by default. */
  controls(_target: PaintTarget): ReactNode {
    return null
  }

  /** A short mark beside its settings about what it holds (Stamp's stamp); none by default. */
  note(_target: PaintTarget): string | null {
    return null
  }
}
