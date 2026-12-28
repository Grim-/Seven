import { RectModePicture } from '../../toolPictures'
import { rectTiles } from '../../../wangAutoTile'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Fills a dragged rectangle, once let go. */
export class RectPaintMode extends PaintMode {
  readonly id = 'rect'
  readonly label = 'Rect'
  readonly picture = <RectModePicture />
  readonly hint = 'Drag a rectangle to fill'
  readonly order = 30
  readonly keybind = { id: 'rect', key: 'U' }
  readonly outlines = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return rectTiles(at.col, at.row, at.col, at.row, spot.target.area)
  }

  span(spot: PaintSpot, from: PaintTile, to: PaintTile): number[] {
    return rectTiles(from.col, from.row, to.col, to.row, spot.target.area)
  }

  spanBadge(start: PaintTile, to: PaintTile): string {
    const w = Math.abs(to.col - start.col) + 1
    const h = Math.abs(to.row - start.row) + 1
    return `${w} × ${h} (${w * h})`
  }
}

registerPaintMode(new RectPaintMode())
