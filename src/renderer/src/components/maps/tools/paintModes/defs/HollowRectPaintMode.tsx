import { HollowRectModePicture } from '../../toolPictures'
import { hollowRectTiles } from '../../../paintShapes'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Draws a rectangular room perimeter / wall frame (`Wall` size sets wall thickness in tiles). */
export class HollowRectPaintMode extends PaintMode {
  readonly id = 'hollow-rect'
  readonly label = 'Wall Box'
  readonly picture = <HollowRectModePicture />
  readonly hint = 'Drag a hollow rectangular room perimeter · Wall sets border thickness'
  readonly order = 32
  readonly keybind = { id: 'hollowRect', key: 'H' }
  readonly sized = true
  readonly sizeLabel = 'Wall'
  readonly outlines = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return hollowRectTiles(at.col, at.row, at.col, at.row, spot.brush.size, spot.target.area)
  }

  span(spot: PaintSpot, from: PaintTile, to: PaintTile): number[] {
    return hollowRectTiles(from.col, from.row, to.col, to.row, spot.brush.size, spot.target.area)
  }

  spanBadge(start: PaintTile, to: PaintTile, shownCount: number): string {
    const w = Math.abs(to.col - start.col) + 1
    const h = Math.abs(to.row - start.row) + 1
    return `${w} × ${h} (${shownCount})`
  }
}

registerPaintMode(new HollowRectPaintMode())
