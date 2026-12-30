import { LineModePicture } from '../../toolPictures'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Paints the brush's footprint along a straight line, once let go. */
export class LinePaintMode extends PaintMode {
  readonly id = 'line'
  readonly label = 'Line'
  readonly picture = <LineModePicture />
  readonly hint = 'Drag a straight line with the brush'
  readonly order = 20
  readonly keybind = { id: 'line', key: 'L', overridesAny: true }
  readonly shaped = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return spot.footprint(at.col, at.row, at.col, at.row)
  }

  spanBadge(start: PaintTile, to: PaintTile): string {
    return `${Math.max(Math.abs(to.col - start.col), Math.abs(to.row - start.row)) + 1} tiles`
  }
}

registerPaintMode(new LinePaintMode())
