import type { ReactNode } from 'react'

/**
 * Around a world map: the map fills the frame and every part goes in one of its edge slots, so no part places
 * itself and parts never overlap on a small window.
 */
export function MapFrame({ top, bottomLeft, bottomRight, onHover, children }: {
  /** Across the top, above the map. */
  top?: ReactNode
  /** Over the map's lower-left corner. */
  bottomLeft?: ReactNode
  /** Over the map's lower-right corner, stacked upwards. */
  bottomRight?: ReactNode
  /** The pointer came over the map (true) or left it. */
  onHover?: (over: boolean) => void
  /** The map. */
  children: ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col" onPointerEnter={onHover && (() => onHover(true))} onPointerLeave={onHover && (() => onHover(false))}>
      {top && <div className="flex shrink-0 justify-center overflow-x-auto phone:justify-start">{top}</div>}
      <div className="relative min-h-0 flex-1">
        {children}
        {bottomLeft && <div className="pointer-events-none absolute bottom-3 left-3 z-30 [&>*]:pointer-events-auto phone:bottom-2 phone:left-2">{bottomLeft}</div>}
        {bottomRight && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-30 flex flex-col items-end gap-2 [&>*]:pointer-events-auto phone:bottom-2 phone:right-2">{bottomRight}</div>
        )}
      </div>
    </div>
  )
}
