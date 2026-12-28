import { PickModePicture } from '../../toolPictures'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Takes what the clicked tile holds into the brush; stays in Pick until right-click. */
export class PickPaintMode extends PaintMode {
  readonly id = 'eyedropper'
  readonly label = 'Pick'
  readonly picture = <PickModePicture />
  readonly hint = 'Click a tile to paint with it; stays in Pick until you right-click'
  readonly order = 50
  readonly keybind = { id: 'pick', key: 'I' }
  readonly cursorClass = 'border-warn bg-warn/18'

  /** Picking needs nothing held. */
  holding(): boolean {
    return true
  }

  hover(): number[] {
    return []
  }

  click(spot: PaintSpot, at: PaintTile): void {
    spot.target.pick(at.col, at.row)
  }
}

registerPaintMode(new PickPaintMode())
