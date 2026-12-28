import { useCallback, useEffect, useState } from 'react'

/**
 * An element's inner size (`clientWidth` × `clientHeight`), kept current as it resizes: give the element `ref` (it may
 * come and go, as in a slate that opens and closes); 0 × 0 while it is not on screen.
 */
export function useElementSize<T extends HTMLElement>(): { ref: (el: T | null) => void; width: number; height: number } {
  const [el, setEl] = useState<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!el) {
      setSize({ width: 0, height: 0 })
      return
    }
    const sync = () => setSize((prev) => (prev.width === el.clientWidth && prev.height === el.clientHeight ? prev : { width: el.clientWidth, height: el.clientHeight }))
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  const ref = useCallback((next: T | null) => setEl(next), [])
  return { ref, ...size }
}
