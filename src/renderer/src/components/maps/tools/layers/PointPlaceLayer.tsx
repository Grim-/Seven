import type { ReactNode } from 'react'
import type { Point } from '@shared/shapes'
import { useToolSurface, type ToolSurfaceHost } from '../ToolSurface'

/** Places one thing per click at the clicked map point; `held` is what the pointer carries while placing, if drawn. */
export function PointPlaceLayer({ host, place, held }: { host: ToolSurfaceHost; place(at: Point): void; held?: ReactNode }) {
  const surface = useToolSurface(host)
  return surface.render({ down: (_e, { point }) => place(point) }, 'border-accent bg-accent/15', undefined, held)
}
