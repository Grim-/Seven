import { PictureLibrary, PictureStrip } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { BrushMixRibbon } from './BrushMixRibbon'
import type { MapBrush } from './MapBrush'
import { useBrushPick } from './useBrushPick'

/**
 * What a brush's palette holds: the brush's settings in one strip, its mix's shares when it holds several, and its
 * searchable, group-filtered, recent-first `PictureLibrary` open directly below so switching tiles, props, creatures,
 * or regions is always a single click and never closes when working on the canvas.
 */
export function BrushPaletteBody<Ctx, Opts extends object>({
  brush,
  props,
  pickedRow = false
}: {
  brush: MapBrush<Ctx, Opts>
  props: ToolProps<Ctx, Opts>
  pickedRow?: boolean
}) {
  const { choices, values, recent, pick } = useBrushPick(brush, props)
  return (
    <>
      <PictureStrip grid={pickedRow}>{brush.settings(props)}</PictureStrip>
      <BrushMixRibbon brush={brush} props={props} />
      <PictureLibrary choices={choices} value={null} values={values} recent={recent} onPick={pick} />
    </>
  )
}
