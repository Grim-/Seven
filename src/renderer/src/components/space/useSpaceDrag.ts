import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { Point } from '@shared/shapes'
import { swallowNextContextMenu } from '../../lib/contextMenuSwallow'
import { useEscapeLayer } from '../../lib/escape'

const SLOP = 6

export interface SpaceDrag<M extends string> {
  mode: M
  delta: Point
  pointer: Point
  center: Point
  shift: boolean
  alt: boolean
}

export function useSpaceDrag<M extends string>(
  enabled: boolean,
  onDrop: (drag: SpaceDrag<M>) => void,
  onTap: (e: PointerEvent, mode: M) => void
) {
  const start = useRef<{ mode: M; at: Point; center: Point; moved: boolean } | null>(null)
  const pendingRef = useRef<SpaceDrag<M> | null>(null)
  const rafRef = useRef<number | null>(null)
  const [live, setLive] = useState<SpaceDrag<M> | null>(null)

  const clearRaf = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  useEffect(() => clearRaf, [])

  const cancel = () => {
    clearRaf()
    pendingRef.current = null
    start.current = null
    setLive(null)
  }

  useEscapeLayer(live !== null, cancel)

  const info = (e: PointerEvent): SpaceDrag<M> | null => {
    const s = start.current
    return s
      ? {
          mode: s.mode,
          delta: { x: e.clientX - s.at.x, y: e.clientY - s.at.y },
          pointer: { x: e.clientX, y: e.clientY },
          center: s.center,
          shift: e.shiftKey,
          alt: e.altKey
        }
      : null
  }

  const begin = (mode: M, box?: RefObject<HTMLElement | null>) => (e: PointerEvent) => {
    if (e.button === 2 && start.current) {
      e.preventDefault()
      e.stopPropagation()
      swallowNextContextMenu()
      cancel()
      return
    }
    // Leave Ctrl/Cmd+Click untouched for multi-select toggling in `useThingPicking`.
    if (!enabled || e.button !== 0 || (mode === 'move' && (e.ctrlKey || e.metaKey))) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const r = (box?.current ?? (e.currentTarget as HTMLElement)).getBoundingClientRect()
    start.current = {
      mode,
      at: { x: e.clientX, y: e.clientY },
      center: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      moved: false
    }
  }

  const move = (e: PointerEvent) => {
    const s = start.current
    if (!s) return
    if (e.button === 2 || (e.buttons & 2) !== 0) {
      e.preventDefault()
      e.stopPropagation()
      swallowNextContextMenu()
      cancel()
      return
    }
    const d = info(e)
    if (!d) return
    if (!s.moved && Math.hypot(d.delta.x, d.delta.y) < SLOP) return
    s.moved = true
    pendingRef.current = d
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null
        if (start.current && pendingRef.current) setLive(pendingRef.current)
      })
    }
  }

  const end = (e: PointerEvent) => {
    clearRaf()
    const s = start.current
    const d = info(e) ?? pendingRef.current
    pendingRef.current = null
    start.current = null
    setLive(null)
    if (!s || !d) return
    if (s.moved) onDrop(d)
    else onTap(e, s.mode)
  }

  return { live, begin, move, end, cancel }
}
