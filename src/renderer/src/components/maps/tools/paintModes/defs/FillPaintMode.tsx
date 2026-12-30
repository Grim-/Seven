import { FillModePicture } from '../../toolPictures'
import type { ReactNode } from 'react'
import { FillChunkLimit } from '../FillChunkLimit'
import { failed } from '../../../../../lib/notify'
import type { PaintTarget } from '../PaintTarget'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/** Fills the touching area of the same thing in one click. */
export class FillPaintMode extends PaintMode {
  readonly id = 'fill'
  readonly label = 'Fill'
  readonly picture = <FillModePicture />
  readonly hint = 'Click to fill the touching area of the same tile'
  readonly order = 40
  readonly keybind = { id: 'fill', key: 'F', overridesAny: true }

  hover(spot: PaintSpot, at: PaintTile): number[] {
    return spot.target.sameArea(at.col, at.row)
  }

  controls(): ReactNode {
    return <FillChunkLimit />
  }

  hoverBadge(_target: PaintTarget, changes: number): string | undefined {
    return changes > 0 ? `${changes} tiles` : undefined
  }

  click(spot: PaintSpot, at: PaintTile, erase: boolean): void {
    spot.target.fill(at.col, at.row, erase).catch(failed('Could not fill'))
  }
}

registerPaintMode(new FillPaintMode())
