import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { VirtualList, type VirtualListHandle } from './VirtualList'
import { cn } from '../../lib/cn'

export interface VirtualGridHandle {
  scrollToItem: (index: number, options?: { align?: 'start' | 'center' | 'end' | 'auto'; behavior?: 'auto' | 'smooth' }) => void
  measure: () => void
}

export interface VirtualGridProps {
  count: number
  scroller: RefObject<HTMLElement | null>
  /** Responsive minimum cell width in px (matches repeat(auto-fill, minmax(cellMin, 1fr))). */
  cellMin?: number
  /** Fixed square/exact cell width in px (matches repeat(auto-fill, cell)). */
  cell?: number
  gap?: number
  rowGap?: number
  estimateRow: number
  measure?: boolean
  overscan?: number
  keyOf?: (index: number) => string | number
  keepMounted?: number[]
  after?: ReactNode[]
  className?: string
  rowClassName?: string
  onColsChange?: (cols: number) => void
  children: (index: number) => ReactNode
}

export function computeGridCols(width: number, cellWidth: number, gap: number): number {
  if (width <= 0 || cellWidth <= 0) return 1
  return Math.max(1, Math.floor((width + gap) / (cellWidth + gap)))
}

export function useContainerWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const sync = () => {
      const next = Math.floor(el.clientWidth)
      setWidth((prev) => (prev === next ? prev : next))
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return width
}

export const VirtualGrid = forwardRef<VirtualGridHandle, VirtualGridProps>(function VirtualGrid(
  {
    count,
    scroller,
    cellMin,
    cell,
    gap = 8,
    rowGap,
    estimateRow,
    measure = true,
    overscan = 4,
    keyOf,
    keepMounted,
    after,
    className,
    rowClassName,
    onColsChange,
    children
  },
  ref
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<VirtualListHandle>(null)
  const width = useContainerWidth(hostRef)
  const colWidth = cell ?? cellMin ?? 160
  const cols = computeGridCols(width, colWidth, gap)
  const effectiveRowGap = rowGap ?? gap
  const afterCount = after?.length ?? 0
  const totalCells = count + afterCount
  const rowCount = totalCells > 0 ? Math.ceil(totalCells / cols) : 0

  useEffect(() => {
    onColsChange?.(cols)
  }, [cols, onColsChange])

  useEffect(() => {
    listRef.current?.measure()
  }, [cols, estimateRow, cell, cellMin])

  const keepRows = useMemo(() => {
    if (!keepMounted?.length) return undefined
    const rows = new Set<number>()
    for (const idx of keepMounted) {
      if (idx >= 0 && idx < totalCells) rows.add(Math.floor(idx / cols))
    }
    return rows.size ? [...rows] : undefined
  }, [keepMounted, cols, totalCells])

  useImperativeHandle(
    ref,
    () => ({
      scrollToItem: (index, options) => {
        if (index < 0 || index >= totalCells) return
        listRef.current?.scrollToIndex(Math.floor(index / cols), options)
      },
      measure: () => listRef.current?.measure()
    }),
    [cols, totalCells]
  )

  const gridStyle = useMemo(
    () => ({
      gridTemplateColumns: cell ? `repeat(${cols}, ${cell}px)` : `repeat(${cols}, minmax(0, 1fr))`,
      columnGap: `${gap}px`
    }),
    [cell, cols, gap]
  )

  const keyOfRef = useRef(keyOf)
  keyOfRef.current = keyOf

  const rowKeyOf = useMemo(() => {
    return (r: number) => {
      const fn = keyOfRef.current
      if (!fn) return r
      const start = r * cols
      return start < count ? `row:${fn(start)}` : `after:${r}`
    }
  }, [cols, count])

  return (
    <div ref={hostRef} className={cn('w-full min-w-0', className)}>
      {rowCount > 0 && (
        <VirtualList
          ref={listRef}
          count={rowCount}
          scroller={scroller}
          estimate={estimateRow}
          gap={effectiveRowGap}
          measure={measure}
          overscan={overscan}
          keyOf={rowKeyOf}
          keepMounted={keepRows}
        >
          {(rowIndex) => {
            const start = rowIndex * cols
            const end = Math.min(totalCells, start + cols)
            return (
              <div className={cn('grid items-start', cell && 'justify-start', rowClassName)} style={gridStyle}>
                {Array.from({ length: end - start }, (_, offset) => {
                  const idx = start + offset
                  if (idx < count) {
                    return (
                      <div key={keyOf ? keyOf(idx) : idx} className="min-w-0">
                        {children(idx)}
                      </div>
                    )
                  }
                  const afterIdx = idx - count
                  return (
                    <div key={`after-${afterIdx}`} className="min-w-0">
                      {after?.[afterIdx]}
                    </div>
                  )
                })}
              </div>
            )
          }}
        </VirtualList>
      )}
    </div>
  )
})
