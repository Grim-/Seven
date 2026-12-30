import type { ReactNode } from 'react'
import type { Point } from '@shared/shapes'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { snapAnchorPoint } from '../propPlacement'
import { useToolSurface, type ToolSurfaceHost } from '../ToolSurface'
import type { MapBrush } from './MapBrush'
import { useBrushControls } from './useBrushControls'

/**
 * A brush that places one thing per click (cast stamped at a spot): its palette at the pointer on its key; holding
 * nothing, a click places nothing. `held` is what the pointer carries, snapped when `gridSnap` is active (`Alt` inverts).
 */
export function PointBrushLayer<Ctx extends ToolSurfaceHost & { gridSnap?: boolean }, Opts extends object>({
  brush,
  place,
  held,
  ...props
}: ToolProps<Ctx, Opts> & { brush: MapBrush<Ctx, Opts>; place: (at: Point) => void; held?: ReactNode }) {
  const surface = useToolSurface(props.ctx)
  const controls = useBrushControls(brush, props)
  const holding = brush.mix(props.opts).length > 0
  const snap = (raw: Point, altHeld: boolean) =>
    snapAnchorPoint(raw, props.ctx.map.tile, Boolean(props.ctx.gridSnap), altHeld)
  return (
    <>
      {surface.render(
        {
          wheel: (e) => controls.wheel(e),
          dropGesture: () => controls.dropGesture(),
          down: (e, { point }) => {
            if (controls.down(e)) return
            if (holding) place(snap(point, e.altKey))
          },
          move: (e) => {
            controls.move(e)
          },
          up: () => {
            controls.up()
          }
        },
        'border-accent bg-accent/15',
        undefined,
        holding ? held : undefined,
        (spot, e) => snap(spot.point, e.altKey)
      )}
      {controls.palette}
    </>
  )
}
