import { useEffect, useState } from 'react'

export function useFrameIndex(count: number, ms: number, restart: string): number {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    setIndex(0)
    if (count < 2) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), Math.max(40, ms))
    return () => window.clearInterval(timer)
  }, [count, ms, restart])
  return count ? index % count : 0
}

export function useGlance(count: number, everySeconds: number, forMs: number, on: boolean): number | null {
  const [glance, setGlance] = useState<number | null>(null)
  useEffect(() => {
    setGlance(null)
    if (!on || !count || everySeconds <= 0) return
    let timer = 0
    const wait = () => {
      timer = window.setTimeout(show, everySeconds * 1000 * (0.5 + Math.random()))
    }
    const show = () => {
      setGlance(Math.floor(Math.random() * count))
      timer = window.setTimeout(() => {
        setGlance(null)
        wait()
      }, forMs)
    }
    wait()
    return () => window.clearTimeout(timer)
  }, [count, everySeconds, forMs, on])
  return glance
}
