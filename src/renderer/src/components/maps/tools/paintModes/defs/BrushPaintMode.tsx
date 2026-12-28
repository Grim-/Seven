import { BrushModePicture } from '../../toolPictures'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Paints the brush's footprint along the drag as it goes. */
export class BrushPaintMode extends PaintMode {
  readonly id = 'brush'
  readonly label = 'Brush'
  readonly picture = <BrushModePicture />
  readonly hint = 'Drag to paint · Shift-drag erases · Alt+click picks a tile'
  readonly order = 10
  readonly keybind = { id: 'brush', key: 'B', overridesAny: true }
  readonly shaped = true
  readonly live = true

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return spot.footprint(at.col, at.row, at.col, at.row)
  }

  spanBadge(_start: PaintTile, _to: PaintTile, touched: number): string {
    return `${touched} tiles`
  }
}

export const BRUSH_PAINT_MODE = new BrushPaintMode()
registerPaintMode(BRUSH_PAINT_MODE)
