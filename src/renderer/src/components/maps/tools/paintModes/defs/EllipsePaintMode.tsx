import { EllipseModePicture } from '../../toolPictures'
import { ellipseTiles } from '../../../paintShapes'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Fills a dragged circle or oval area, committed on release. */
export class EllipsePaintMode extends PaintMode {
  readonly id = 'ellipse'
  readonly label = 'Ellipse'
  readonly picture = <EllipseModePicture />
  readonly hint = 'Drag a circle or oval area to fill'
  readonly order = 34
  readonly keybind = { id: 'ellipse', key: 'E' }
  readonly outlines = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return ellipseTiles(at.col, at.row, at.col, at.row, spot.target.area)
  }

  span(spot: PaintSpot, from: PaintTile, to: PaintTile): number[] {
    return ellipseTiles(from.col, from.row, to.col, to.row, spot.target.area)
  }

  spanBadge(start: PaintTile, to: PaintTile, shownCount: number): string {
    const w = Math.abs(to.col - start.col) + 1
    const h = Math.abs(to.row - start.row) + 1
    return `${w} × ${h} (${shownCount})`
  }
}

registerPaintMode(new EllipsePaintMode())
