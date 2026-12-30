import { cn } from '../../lib/cn'

/** The pointer light laid over something that already has its own look: put it inside a `.lit` element with `{...pointerLight}`. */
export function PointerGlow({ className }: { className?: string }) {
  return <span aria-hidden className={cn('light-glow', className)} />
}
