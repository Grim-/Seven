import { useEffect, useState, type RefObject } from 'react'

/** Whether an element is (or is about to be) in view, so costly content can wait until someone can see it. */
export function useOnScreen(ref: RefObject<HTMLElement | null>, margin = '80px'): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { rootMargin: margin })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, margin])
  return seen
}
