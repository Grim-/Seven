import { useMemo, type ReactNode } from 'react'
import type { Point } from '@shared/shapes'
import { ViewArea, useViewArea } from './viewZoom'

/** What is on screen, as seen by something drawn `offset` from the space's top-left (a layer at its offset). */
export function OffsetViewArea({ offset, children }: { offset: Point; children: ReactNode }) {
  const area = useViewArea()
  const shifted = useMemo(() => (area ? { ...area, x: area.x - offset.x, y: area.y - offset.y } : null), [area, offset.x, offset.y])
  return <ViewArea.Provider value={shifted}>{children}</ViewArea.Provider>
}
