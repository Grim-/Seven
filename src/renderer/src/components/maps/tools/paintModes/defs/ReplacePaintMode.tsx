import { ReplaceModePicture } from '../../toolPictures'
import type { PaintTarget } from '../PaintTarget'
import { PaintMode, type PaintSpot, type PaintTile } from '../PaintMode'
import { registerPaintMode } from '../registry'

/**
 * Paints only over tiles matching the terrain family (or exact tile when Blend is off) or collision type
 * under the initial stroke-start tile — leaving every adjacent terrain or collision patch untouched.
 */
export class ReplacePaintMode extends PaintMode {
  readonly id = 'replace'
  readonly label = 'Replace'
  readonly picture = <ReplaceModePicture />
  readonly hint = 'Drag to replace only tiles matching the terrain or collision where the stroke started'
  readonly order = 25
  readonly keybind = { id: 'replace', key: 'W' }
  readonly shaped = true
  readonly live = true

  override strokeFilter(target: PaintTarget, origin: PaintTile): ((tile: number) => boolean) | null {
    return target.matcherAt(origin.col, origin.row)
  }

  hover(spot: PaintSpot, at: PaintTile): number[] {
    const match = spot.target.matcherAt(at.col, at.row)
    return spot.footprint(at.col, at.row, at.col, at.row).filter(match)
  }

  spanBadge(_start: PaintTile, _to: PaintTile, touched: number): string {
    return `${touched} replaced`
  }
}

registerPaintMode(new ReplacePaintMode())
