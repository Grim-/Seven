import { LassoModePicture } from '../../toolPictures'
import { polygonFillTiles } from '../../../paintShapes'
import { rectTiles } from '../../../wangAutoTile'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Freehand dragged loop that auto-closes start-to-end and fills the enclosed polygon on release. */
export class LassoPaintMode extends PaintMode {
  readonly id = 'lasso'
  readonly label = 'Lasso'
  readonly picture = <LassoModePicture />
  readonly hint = 'Drag a freehand loop to fill the enclosed area on release (Right-click cancels)'
  readonly order = 38
  readonly keybind = { id: 'lasso', key: 'A' }
  readonly freehand = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return rectTiles(at.col, at.row, at.col, at.row, spot.target.area)
  }

  override trailSpan(spot: PaintSpot, trail: readonly PaintTile[]): number[] {
    return polygonFillTiles(trail, spot.target.area)
  }

  /** A loop drawn by hand. */
  override sample(spot: PaintSpot): number[] {
    const { area } = spot.target
    const loop = Array.from({ length: 24 }, (_, i): PaintTile => {
      const turn = (i / 24) * Math.PI * 2
      const reach = 0.36 + 0.07 * Math.sin(turn * 3)
      return {
        col: Math.round(area.column + area.columns / 2 + Math.cos(turn) * reach * area.columns),
        row: Math.round(area.row + area.rows / 2 + Math.sin(turn) * reach * area.rows)
      }
    })
    return this.trailSpan(spot, loop)
  }

  override trailBadge(_trail: readonly PaintTile[], tileCount: number): string {
    return `${tileCount} tiles`
  }
}

registerPaintMode(new LassoPaintMode())
