import { HollowEllipseModePicture } from '../../toolPictures'
import { hollowEllipseTiles } from '../../../paintShapes'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Draws a circular or oval room wall, arena ring, or moat (`Wall` size sets ring thickness in tiles). */
export class HollowEllipsePaintMode extends PaintMode {
  readonly id = 'hollow-ellipse'
  readonly label = 'Ring Oval'
  readonly picture = <HollowEllipseModePicture />
  readonly hint = 'Drag a circular or oval ring wall · Wall sets ring thickness'
  readonly order = 36
  readonly keybind = { id: 'hollowEllipse', key: 'Q' }
  readonly sized = true
  readonly sizeLabel = 'Wall'
  readonly outlines = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return hollowEllipseTiles(at.col, at.row, at.col, at.row, spot.brush.size, spot.target.area)
  }

  span(spot: PaintSpot, from: PaintTile, to: PaintTile): number[] {
    return hollowEllipseTiles(from.col, from.row, to.col, to.row, spot.brush.size, spot.target.area)
  }

  spanBadge(start: PaintTile, to: PaintTile, shownCount: number): string {
    const w = Math.abs(to.col - start.col) + 1
    const h = Math.abs(to.row - start.row) + 1
    return `${w} × ${h} (${shownCount})`
  }
}

registerPaintMode(new HollowEllipsePaintMode())
