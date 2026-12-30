import { StampModePicture } from '../../toolPictures'
import { stampTiles } from '../../../wangAutoTile'
import type { PaintModeHost, PaintTarget } from '../PaintTarget'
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
  suits(target: PaintModeHost): boolean {
    return target.stamp !== undefined
  }

  holding(target: PaintTarget): boolean {
    return Boolean(target.stamp)
  }

  hover(spot: PaintSpot, at: PaintTile): number[] {
    const { stamp, area } = spot.target
    return stamp ? stampTiles(stamp.mask, stamp.width, stamp.height, at.col, at.row, area) : []
  }

  override sampleRows(): number {
    return 30
  }

  /** The whole stamp, made smaller when it is bigger than the patch. */
  override sample(spot: PaintSpot): number[] {
    const { stamp, area } = spot.target
    if (!stamp) return []
    const shrink = Math.max(1, stamp.width / (area.columns - 2), stamp.height / (area.rows - 2))
    const width = Math.max(1, Math.floor(stamp.width / shrink))
    const height = Math.max(1, Math.floor(stamp.height / shrink))
    const mask = Uint8Array.from({ length: width * height }, (_, i) => stamp.mask[Math.floor(Math.floor(i / width) * shrink) * stamp.width + Math.floor((i % width) * shrink)] ?? 0)
    return stampTiles(mask, width, height, area.column + Math.floor(area.columns / 2), area.row + Math.floor(area.rows / 2), area)
  }

  hoverBadge(target: PaintTarget): string | undefined {
    return this.note(target) ?? undefined
  }

  hidesCursor(target: PaintTarget): boolean {
    return Boolean(target.stamp)
  }

  click(spot: PaintSpot, at: PaintTile, erase: boolean): void {
    const tiles = this.hover(spot, at)
    if (tiles.length > 0) void spot.target.paint(tiles, erase, false)
  }

  picked(target: PaintModeHost): void {
    if (!target.stamp) target.openStamps?.()
  }

  note(target: PaintModeHost): string | null {
    const { stamp } = target
    return stamp ? stamp.label ?? `${stamp.width}×${stamp.height} stamp` : null
  }
}

export const STAMP_PAINT_MODE = new StampPaintMode()
registerPaintMode(STAMP_PAINT_MODE)
