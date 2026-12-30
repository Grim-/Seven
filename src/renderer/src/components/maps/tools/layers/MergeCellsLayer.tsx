import { useEffect, useMemo, useRef, useState } from 'react'
import type { MapCell } from '@shared/game/geography'
import { MapCells } from '@shared/game/cells/MapCells'
import type { Point } from '@shared/shapes'
import type { CellEditHost } from '../cellTools'
import { useToolSurface, type SurfaceSpot } from '../ToolSurface'
import { CellMarks } from './CellMarks'

const CLICK_SLOP = 5

/**
 * Click or click-drag across touching cells of the same domain to pick them (Merge's Enter key or Slate button merges them).
 * Clicking an already-picked cell without dragging unpicks it.
 */
export function MergeCellsLayer({ host, picked, onPick }: { host: CellEditHost; picked: string[]; onPick(ids: string[]): void }) {
  const surface = useToolSurface(host)
  const [hover, setHover] = useState<MapCell | null>(null)
  const { area } = surface
  const cells = MapCells.of(host.map)
  const pickedCells = useMemo(() => picked.flatMap((id) => cells.find(id) ?? []), [cells, picked])
  const sweepRef = useRef<{
    start: Point
    last: Point
    startHad: boolean
    startCellId: string | null
    dragged: boolean
    domain: string | null
    ids: Set<string>
  } | null>(null)
  const rafRef = useRef<number | null>(null)
  const latestOnPick = useRef(onPick)
  latestOnPick.current = onPick

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    },
    []
  )

  const flushSweep = () => {
    if (rafRef.current !== null) return
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null
      const s = sweepRef.current
      if (s) latestOnPick.current([...s.ids])
    })
  }

  return surface.render(
    {
      down: (e, { point }) => {
        const cell = cells.at(point)
        e.currentTarget.setPointerCapture(e.pointerId)
        const baseDomain = pickedCells[0]?.domain ?? cell?.domain ?? null
        const ids = new Set(picked)
        const startHad = Boolean(cell && ids.has(cell.id))
        if (cell && !startHad && (!baseDomain || cell.domain === baseDomain)) {
          ids.add(cell.id)
          onPick([...ids])
        }
        sweepRef.current = {
          start: point,
          last: point,
          startHad,
          startCellId: cell?.id ?? null,
          dragged: false,
          domain: baseDomain,
          ids
        }
      },
      move: (_e, { point }, coalesced: readonly SurfaceSpot[]) => {
        const s = sweepRef.current
        if (!s) {
          const cell = cells.at(point)
          setHover((prev) => (prev?.id === cell?.id ? prev : cell))
          return
        }
        let added = false
        for (const sample of coalesced) {
          if (!s.dragged && Math.hypot(sample.point.x - s.start.x, sample.point.y - s.start.y) <= CLICK_SLOP) continue
          s.dragged = true
          const cuts = cells.crossings(s.last, sample.point)
          const visit = (pt: Point) => {
            const c = cells.at(pt)
            if (!c) return
            if (!s.domain) s.domain = c.domain
            if (c.domain === s.domain && !s.ids.has(c.id)) {
              s.ids.add(c.id)
              added = true
            }
          }
          for (let i = 1; i < cuts.length; i++) {
            visit({ x: (cuts[i - 1].x + cuts[i].x) / 2, y: (cuts[i - 1].y + cuts[i].y) / 2 })
          }
          visit(sample.point)
          s.last = sample.point
        }
        if (added) flushSweep()
        surface.cursor.badge(s.ids.size >= 2 ? `${s.ids.size} picked · Enter merges` : undefined, point.x, point.y)
      },
      up: () => {
        const s = sweepRef.current
        sweepRef.current = null
        surface.cursor.badge(undefined, 0, 0)
        if (!s) return
        if (!s.dragged && s.startHad && s.startCellId) {
          s.ids.delete(s.startCellId)
          onPick([...s.ids])
        } else if (s.dragged) {
          onPick([...s.ids])
        }
      },
      leave: () => {
        if (!sweepRef.current) setHover(null)
      },
      dropGesture: () => {
        if (sweepRef.current) {
          sweepRef.current = null
          surface.cursor.badge(undefined, 0, 0)
          return true
        }
        if (!picked.length) return false
        onPick([])
        return true
      }
    },
    'border-transparent',
    <>
      <CellMarks area={area} cells={pickedCells} className="fill-accent/30 stroke-accent" />
      {hover && !picked.includes(hover.id) && <CellMarks area={area} cells={[hover]} className="fill-accent/10 stroke-accent/60" />}
    </>
  )
}
