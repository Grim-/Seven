import { useEffect, useRef, useState } from 'react'

/** Runs `go` once the node's own hold has elapsed; 0 or unset waits for the player instead. */
export function useAutoAdvance(ms: number | undefined, go: () => void): void {
  const latest = useRef(go)
  latest.current = go
  useEffect(() => {
    const delay = Math.max(0, ms ?? 0)
    if (!delay) return
    const timer = window.setTimeout(() => latest.current(), delay)
    return () => window.clearTimeout(timer)
  }, [ms])
}

export interface TypedText {
  shown: string
  done: boolean
  finish: () => void
}

/** Visual-Novel character-by-character reveal; a click mid-reveal finishes the line instead of advancing. */
export function useTypewriter(text: string, enabled = false, speedMs = 16): TypedText {
  const [count, setCount] = useState(() => (enabled ? 0 : text.length))

  useEffect(() => {
    setCount(enabled ? 0 : text.length)
  }, [text, enabled])

  useEffect(() => {
    if (!enabled || count >= text.length) return
    const timer = window.setTimeout(() => setCount((c) => Math.min(text.length, c + 1)), Math.max(4, speedMs))
    return () => window.clearTimeout(timer)
  }, [enabled, count, text, speedMs])

  const done = !enabled || count >= text.length
  return { shown: done ? text : text.slice(0, count), done, finish: () => setCount(text.length) }
}
