import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export type BeatPointerDragPayload =
  | { kind: 'line'; fromIdx: number; label: string }
  | { kind: 'beat'; fromBeatIdx: number; label: string }

export interface LineDropSlot {
  beatIdx: number
  localPos: number
}

export interface ActivePointerDrag {
  payload: BeatPointerDragPayload
  x: number
  y: number
}

const DRAG_THRESHOLD_PX = 4

/**
 * Rock-solid pointer-event drag-and-drop for Visual Novel Beats and Lines.
 * Avoids Chromium/Electron HTML5 `draggable` aborts on DOM re-renders and guarantees
 * reliable cleanup via window pointerup/pointercancel/Escape listeners.
 */
export function useBeatPointerDrag({
  containerRef,
  onDropLineToBeat,
  onDropBeat
}: {
  containerRef: RefObject<HTMLElement | null>
  onDropLineToBeat: (fromIdx: number, targetBeatIdx: number, insertLocalPos: number) => void
  onDropBeat: (fromBeatIdx: number, insertBeatIdx: number) => void
}) {
  const [activeDrag, setActiveDrag] = useState<ActivePointerDrag | null>(null)
  const [lineDrop, setLineDrop] = useState<LineDropSlot | null>(null)
  const [beatDropIdx, setBeatDropIdx] = useState<number | null>(null)

  const cbRef = useRef({ onDropLineToBeat, onDropBeat })
  cbRef.current = { onDropLineToBeat, onDropBeat }

  const pendingRef = useRef<{
    payload: BeatPointerDragPayload
    startX: number
    startY: number
    started: boolean
    pointerId: number
  } | null>(null)
  const lineDropRef = useRef<LineDropSlot | null>(null)
  const beatDropRef = useRef<number | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  const computeBeatDrop = useCallback(
    (clientY: number): number | null => {
      const root = containerRef.current
      if (!root) return null
      const els = Array.from(root.querySelectorAll<HTMLElement>('[data-drop-beat]'))
      if (!els.length) return null
      let best = 0
      for (let i = 0; i < els.length; i += 1) {
        const rect = els[i].getBoundingClientRect()
        const beatIdx = Number(els[i].dataset.dropBeat)
        const mid = rect.top + rect.height / 2
        if (clientY >= mid) {
          best = beatIdx + 1
        }
      }
      return best
    },
    [containerRef]
  )

  const computeLineDrop = useCallback(
    (clientY: number): LineDropSlot | null => {
      const root = containerRef.current
      if (!root) return null
      const candidates: { beatIdx: number; localPos: number; dist: number }[] = []

      const lineEls = root.querySelectorAll<HTMLElement>('[data-drop-line]')
      for (const el of lineEls) {
        const beatIdx = Number(el.dataset.beatIdx)
        const localIdx = Number(el.dataset.localIdx)
        if (!Number.isFinite(beatIdx) || !Number.isFinite(localIdx)) continue
        const rect = el.getBoundingClientRect()
        const mid = rect.top + rect.height / 2
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return { beatIdx, localPos: clientY >= mid ? localIdx + 1 : localIdx }
        }
        const edgeY = clientY < rect.top ? rect.top : rect.bottom
        candidates.push({
          beatIdx,
          localPos: clientY >= mid ? localIdx + 1 : localIdx,
          dist: Math.abs(clientY - edgeY)
        })
      }

      const headerEls = root.querySelectorAll<HTMLElement>('[data-drop-beat-header]')
      for (const el of headerEls) {
        const beatIdx = Number(el.dataset.dropBeatHeader)
        if (!Number.isFinite(beatIdx)) continue
        const rect = el.getBoundingClientRect()
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return { beatIdx, localPos: 0 }
        }
        candidates.push({
          beatIdx,
          localPos: 0,
          dist: Math.abs(clientY - (rect.top + rect.height / 2))
        })
      }

      const footerEls = root.querySelectorAll<HTMLElement>('[data-drop-beat-footer]')
      for (const el of footerEls) {
        const beatIdx = Number(el.dataset.dropBeatFooter)
        const count = Number(el.dataset.beatCount)
        if (!Number.isFinite(beatIdx) || !Number.isFinite(count)) continue
        const rect = el.getBoundingClientRect()
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return { beatIdx, localPos: count }
        }
        candidates.push({
          beatIdx,
          localPos: count,
          dist: Math.abs(clientY - (rect.top + rect.height / 2))
        })
      }

      if (!candidates.length) return null
      candidates.sort((a, b) => a.dist - b.dist)
      return { beatIdx: candidates[0].beatIdx, localPos: candidates[0].localPos }
    },
    [containerRef]
  )

  const clearAll = useCallback(() => {
    cleanupRef.current?.()
    cleanupRef.current = null
    pendingRef.current = null
    lineDropRef.current = null
    beatDropRef.current = null
    setActiveDrag(null)
    setLineDrop(null)
    setBeatDropIdx(null)
  }, [])

  useEffect(() => clearAll, [clearAll])

  const beginDrag = useCallback(
    (e: React.PointerEvent, payload: BeatPointerDragPayload) => {
      if (e.button !== 0) return
      clearAll()
      const startX = e.clientX
      const startY = e.clientY
      const pointerId = e.pointerId
      pendingRef.current = { payload, startX, startY, started: false, pointerId }

      const onMove = (ev: PointerEvent) => {
        const cur = pendingRef.current
        if (!cur || ev.pointerId !== cur.pointerId) return
        const dx = ev.clientX - cur.startX
        const dy = ev.clientY - cur.startY
        if (!cur.started) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
          cur.started = true
        }
        ev.preventDefault()
        setActiveDrag({ payload: cur.payload, x: ev.clientX, y: ev.clientY })
        if (cur.payload.kind === 'beat') {
          const next = computeBeatDrop(ev.clientY)
          beatDropRef.current = next
          setBeatDropIdx(next)
          lineDropRef.current = null
          setLineDrop(null)
        } else {
          const next = computeLineDrop(ev.clientY)
          lineDropRef.current = next
          setLineDrop(next)
          beatDropRef.current = null
          setBeatDropIdx(null)
        }
      }

      const finish = (ev: PointerEvent, cancelled: boolean) => {
        const cur = pendingRef.current
        if (!cur || ev.pointerId !== cur.pointerId) return
        const wasStarted = cur.started
        const dragged = cur.payload
        const finalLine = lineDropRef.current
        const finalBeat = beatDropRef.current
        clearAll()
        if (!wasStarted || cancelled) return
        if (dragged.kind === 'beat' && finalBeat !== null) {
          cbRef.current.onDropBeat(dragged.fromBeatIdx, finalBeat)
        } else if (dragged.kind === 'line' && finalLine !== null) {
          cbRef.current.onDropLineToBeat(dragged.fromIdx, finalLine.beatIdx, finalLine.localPos)
        }
      }

      const onUp = (ev: PointerEvent) => finish(ev, false)
      const onCancel = (ev: PointerEvent) => finish(ev, true)
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') clearAll()
      }

      window.addEventListener('pointermove', onMove, { passive: false })
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancel)
      window.addEventListener('keydown', onKey)

      cleanupRef.current = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        window.removeEventListener('keydown', onKey)
      }
    },
    [clearAll, computeBeatDrop, computeLineDrop]
  )

  return {
    activeDrag,
    lineDrop,
    beatDropIdx,
    beginLineDrag: (e: React.PointerEvent, fromIdx: number, label: string) =>
      beginDrag(e, { kind: 'line', fromIdx, label }),
    beginBeatDrag: (e: React.PointerEvent, fromBeatIdx: number, label: string) =>
      beginDrag(e, { kind: 'beat', fromBeatIdx, label })
  }
}
