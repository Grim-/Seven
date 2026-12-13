import { useEffect, useState } from 'react'

interface Bucket {
  now: number
  timer: ReturnType<typeof setInterval>
  listeners: Set<(now: number) => void>
}

const buckets = new Map<number, Bucket>()

function subscribeNow(every: number, listener: (now: number) => void): () => void {
  let bucket = buckets.get(every)
  if (!bucket) {
    const listeners = new Set<(now: number) => void>()
    const b: Bucket = {
      now: Date.now(),
      listeners,
      timer: setInterval(() => {
        b.now = Date.now()
        for (const fn of b.listeners) fn(b.now)
      }, every)
    }
    buckets.set(every, b)
    bucket = b
  }
  bucket.listeners.add(listener)
  return () => {
    const current = buckets.get(every)
    if (!current) return
    current.listeners.delete(listener)
    if (current.listeners.size === 0) {
      clearInterval(current.timer)
      buckets.delete(every)
    }
  }
}

export function useNow(every: number, running = true): number {
  const [now, setNow] = useState(() => buckets.get(every)?.now ?? Date.now())
  useEffect(() => {
    if (!running) return
    setNow(buckets.get(every)?.now ?? Date.now())
    return subscribeNow(every, setNow)
  }, [every, running])
  return now
}
