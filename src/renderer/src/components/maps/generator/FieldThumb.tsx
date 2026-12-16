import { useEffect, useRef } from 'react'
import { cn } from '../../../lib/cn'
import { renderFieldToCanvas } from './renderSignalToCanvas'

/** Small pixel thumbnail of one named map gen field, drawn as the theme ramp. */
export function FieldThumb({
  values,
  width,
  height,
  className
}: {
  values: Float32Array
  width: number
  height: number
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) renderFieldToCanvas(ref.current, values, width, height, 64)
  }, [values, width, height])
  return (
    <canvas
      ref={ref}
      className={cn('h-12 w-12 shrink-0 border border-line/50 bg-bg [image-rendering:pixelated]', className)}
    />
  )
}
