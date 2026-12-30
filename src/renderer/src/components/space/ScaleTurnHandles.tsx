import type { PointerEvent, RefObject } from 'react'
import type { useSpaceDrag } from './useSpaceDrag'

type Drag<M extends string> = ReturnType<typeof useSpaceDrag<M>>

/**
 * The scale corner and, when `turn` is given, the turn handle of a picture or prop that keeps its shape.
 * They drive a `useSpaceDrag` controller with the modes they are given; the maths is `scaleBy` and `turnTo`
 * in `@shared/boxEdit`.
 */
export function ScaleTurnHandles<M extends string>({ drag, box, scale, turn }: { drag: Drag<M>; box: RefObject<HTMLElement | null>; scale: M; turn?: M }) {
  const grip = (mode: M) => ({
    'data-hit': true,
    'data-keep': true,
    'data-canvas-ui': true,
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault()
      drag.begin(mode, box)(e)
    },
    onPointerMove: drag.move,
    onPointerUp: drag.end,
    onPointerCancel: drag.cancel
  })
  return (
    <>
      {turn !== undefined && <span {...grip(turn)} title="Turn (Shift: any angle)" className="shape-handle shape-point pointer-events-auto -top-5 left-1/2 cursor-grab rounded-full touch-none" />}
      <span {...grip(scale)} title="Scale" className="shape-handle pointer-events-auto -bottom-1 -right-1 cursor-nwse-resize touch-none" />
    </>
  )
}
