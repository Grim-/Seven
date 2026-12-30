import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/cn'
import { skinSurface } from '../skins/skinSurface'
import { useEscapeLayer } from '../../lib/escape'
import { fitNear, type NearAlign, type NearSide } from '../../lib/fitNear'

const CLOSE_FLOATS_EVENT = 'seven:close-float-layers'

/** Closes every open `FloatLayer` popover/dropdown (e.g. when a Modal opens or a context-menu action fires). */
export function closeAllFloatLayers(): void {
  window.dispatchEvent(new Event(CLOSE_FLOATS_EVENT))
}

export function FloatLayer({
  anchor,
  at,
  stays = false,
  keepOnScroll = false,
  onClose,
  className,
  side = 'bottom',
  align = 'end',
  children
}: {
  /** What it opens beside; or `at`, a window point (where the pointer was). */
  anchor?: RefObject<HTMLElement | null>
  at?: { x: number; y: number }
  /** Stays open when clicking or scrolling elsewhere: only Escape or its owner closes it (a brush palette, used beside the map). */
  stays?: boolean
  /** Clicking elsewhere still closes it, but scrolling elsewhere doesn't (a chat opened from it scrolls by itself). */
  keepOnScroll?: boolean
  onClose: () => void
  className?: string
  side?: NearSide
  align?: NearAlign
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const point = useRef(at)
  point.current = at

  const place = () => {
    const el = box.current
    const near = point.current ? new DOMRect(point.current.x, point.current.y, 0, 0) : anchor?.current?.getBoundingClientRect()
    if (!el || !near) return
    const { left, top } = fitNear(near, el.getBoundingClientRect(), side, align)
    el.style.left = `${left}px`
    el.style.top = `${top}px`
    el.style.visibility = 'visible'
  }

  useLayoutEffect(() => {
    if (!box.current) return
    place()
    const observer = new ResizeObserver(place)
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [side, align, at?.x, at?.y])

  useEffect(() => {
    const inside = (e: Event) => anchor?.current?.contains(e.target as Node) || box.current?.contains(e.target as Node) || !!(e.target as Element | null)?.closest?.('[data-layer], [data-seven-menu]')
    const away = (e: Event) => !stays && !inside(e) && close.current()
    const scrolled = (e: Event) => !keepOnScroll && away(e)
    const forceClose = () => close.current()
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', place)
    window.addEventListener(CLOSE_FLOATS_EVENT, forceClose)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('resize', place)
      window.removeEventListener(CLOSE_FLOATS_EVENT, forceClose)
    }
  }, [])

  useEscapeLayer(true, () => close.current())
  return createPortal(
    <div
      ref={box}
      data-layer
      data-canvas-ui
      {...skinSurface('popover')}
      style={{ position: 'fixed', left: 0, top: 0, visibility: 'hidden' }}
      className={cn('z-[500] flex max-h-[calc(100vh-8px)] tablet:max-h-[calc(100%-12px)] tablet:max-w-[calc(100%-8px)] flex-col overflow-y-auto border border-line tone-bg-95 shadow-[0_0_24px_color-mix(in_srgb,var(--color-shade)_60%,transparent)] backdrop-blur-[var(--panel-blur)]', className)}
    >
      {children}
    </div>,
    document.body
  )
}
