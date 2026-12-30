import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Whether a one-row strip has to go compact to fit: true once its content overflows its width, false again once the
 * strip is as wide as the full layout needed. Follows the strip's and its children's sizes as they change.
 */
export function useCompactWhenCrowded<T extends HTMLElement>(): { ref: (el: T | null) => void; compact: boolean } {
  const [el, setEl] = useState<T | null>(null)
  const [compact, setCompact] = useState(false)
  const fullWidth = useRef(0)
  useLayoutEffect(() => {
    if (!el) return
    const check = () => {
      if (!compact) {
        if (el.scrollWidth <= el.clientWidth) return
        fullWidth.current = el.scrollWidth
        setCompact(true)
      } else if (el.clientWidth >= fullWidth.current) {
        setCompact(false)
      }
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(el)
    for (const child of Array.from(el.children)) observer.observe(child)
    return () => observer.disconnect()
  }, [el, compact])
  return { ref: setEl, compact }
}
