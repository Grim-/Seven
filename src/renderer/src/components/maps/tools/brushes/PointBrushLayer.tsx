import type { ReactNode } from 'react'
import type { Point } from '@shared/shapes'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { useToolSurface, type ToolSurfaceHost } from '../ToolSurface'
import type { MapBrush } from './MapBrush'
import { useBrushControls } from './useBrushControls'

/**
 * A brush that places one thing per click (cast stamped at a spot): its palette at the pointer on its key; holding
 * nothing, a click places nothing. `held` is what the pointer carries.
 */
export function PointBrushLayer<Ctx extends ToolSurfaceHost, Opts extends object>({
  brush,
  place,
  held,
  ...props
}: ToolProps<Ctx, Opts> & { brush: MapBrush<Ctx, Opts>; place: (at: Point) => void; held?: ReactNode }) {
  const surface = useToolSurface(props.ctx)
  const controls = useBrushControls(brush, props)
  const holding = brush.mix(props.opts).length > 0
  return (
    <>
      {surface.render(
        {
          wheel: (e) => controls.wheel(e),
          dropGesture: () => controls.dropGesture(),
          down: (e, { point }) => {
            if (controls.down(e)) return
            if (holding) place(point)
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
        holding ? held : undefined
      )}
      {controls.palette}
    </>
  )
}
