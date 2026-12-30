import type { ReactNode } from 'react'
import { STUDIO_BAR_FRAME } from '../../canvasEditor'
import { cn } from '../../../lib/cn'
import { useCompactWhenCrowded } from '../../../lib/useCompactWhenCrowded'

/**
 * Shared floating top bar for both Map Studio and World Studio: one row, left / center / right, each group in the same
 * frame, without blocking panning in the gaps between groups. When the row would not fit, labelled buttons drop to their
 * icons (`STUDIO_BAR_LABEL`) instead of wrapping.
 */
export function StudioMapTopBar({
  left,
  center,
  right
}: {
  left: ReactNode
  center: ReactNode
  right: ReactNode
}) {
  const { ref, compact } = useCompactWhenCrowded<HTMLDivElement>()
  return (
    <div
      ref={ref}
      data-compact={compact || undefined}
      className="group/studiobar pointer-events-none absolute inset-x-3 top-2.5 z-30 flex flex-nowrap items-center justify-between gap-2 font-ui select-none"
    >
      <div className={cn(STUDIO_BAR_FRAME, 'pointer-events-auto shrink-0 gap-1')}>{left}</div>
      <div className="pointer-events-auto flex shrink-0 items-center">{center}</div>
      <div className={cn(STUDIO_BAR_FRAME, 'pointer-events-auto shrink-0 gap-1')}>{right}</div>
    </div>
  )
}
