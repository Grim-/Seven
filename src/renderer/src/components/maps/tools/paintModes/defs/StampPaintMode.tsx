import { StampModePicture } from '../../toolPictures'
import { stampTiles } from '../../../wangAutoTile'
import type { PaintTarget } from '../PaintTarget'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Stamps the shape of a map made in the generator in one click; picking it with no stamp opens the generator. */
export class StampPaintMode extends PaintMode {
  readonly id = 'stamp'
  readonly label = 'Stamp'
  readonly picture = <StampModePicture />
  readonly hint = 'Click to stamp a map made in the generator'
  readonly order = 60

  /** Only targets that take stamps. */
  suits(target: PaintTarget): boolean {
    return target.stamp !== undefined
  }

  holding(target: PaintTarget): boolean {
    return Boolean(target.stamp)
  }

  hover(spot: PaintSpot, at: PaintTile): number[] {
    const { stamp, area } = spot.target
    return stamp ? stampTiles(stamp.mask, stamp.width, stamp.height, at.col, at.row, area) : []
  }

  hoverBadge(target: PaintTarget): string | undefined {
    return this.note(target) ?? undefined
  }

  hidesCursor(target: PaintTarget): boolean {
    return Boolean(target.stamp)
  }

  click(spot: PaintSpot, at: PaintTile, erase: boolean): void {
    const tiles = this.hover(spot, at)
    if (tiles.length > 0) spot.target.paint(tiles, erase, false)
  }

  picked(target: PaintTarget): void {
    if (!target.stamp) target.openStamps?.()
  }

  note(target: PaintTarget): string | null {
    const { stamp } = target
    return stamp ? stamp.label ?? `${stamp.width}×${stamp.height} stamp` : null
  }
}

export const STAMP_PAINT_MODE = new StampPaintMode()
registerPaintMode(STAMP_PAINT_MODE)
