import { useRef, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { useElementSize } from '../../lib/useElementSize'
import { useOnScreen } from '../../lib/useOnScreen'

/**
 * The real thing, live, shrunk to fill whatever holds it: laid out `width` wide, then scaled. It can't be
 * clicked or focused, and is only drawn while in view.
 */
export function LivePreview({ width = 320, className, children }: { width?: number; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const seen = useOnScreen(box)
  const { ref, width: across, height: down } = useElementSize<HTMLDivElement>()
  const scale = across / width
  return (
    <div ref={box} className={cn('h-full w-full', className)}>
      <div ref={ref} className="relative h-full w-full overflow-hidden">
        {seen && scale > 0 && (
          <div inert className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ width, height: down / scale, transform: `scale(${scale})` }}>
            {children}
          </div>
        )}
      </div>
    </div>
  )
}
