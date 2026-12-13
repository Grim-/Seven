import { useMemo, useLayoutEffect, type ReactNode } from 'react'
import { mapArea, type MapData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { buildNavGrid } from '@shared/game/nav'
import { Button } from '../ui'

export function pointPreview(map: MapData) {
  const area = mapArea(map)
  const grid = buildNavGrid(map)
  return {
    map, area, grid,
    valid: (p: Point) => p.x >= 0 && p.y >= 0 && p.x < area.w && p.y < area.h && grid.open(...grid.cellOf(p))
  }
}

export interface EntranceCanvas {
  preview: ReturnType<typeof pointPreview>
  point?: Point
  reference?: Point
  change: (point: Point) => void
  close: () => void
}

export type ShowEntranceCanvas = (canvas: EntranceCanvas | null) => void

export function EntrancePointPicker({ preview, label, point, reference, change, close, confirm, back, action, maps, show }: EntranceCanvas & {
  show: ShowEntranceCanvas
  label: string
  confirm: () => void
  back?: () => void
  action: string
  maps?: ReactNode
}) {
  useLayoutEffect(() => {
    show({ preview, point, reference, change, close })
    return () => show(null)
  }, [show, preview, point, reference?.x, reference?.y])
  const valid = point && preview.valid(point)
  return <div className="flex flex-col gap-2 border-y border-line py-2">
    <strong>{label} · {preview.map.name}</strong>
    {maps}
    <div className="flex flex-wrap items-center gap-2">
      <span role="status" className={point && !valid ? 'text-alert' : 'text-dim'}>
        {point && !valid ? 'Blocked or outside map. Choose an open point.' : 'Click to place · Drag to pan · Scroll to zoom'}
      </span>
      <Button variant="ghost" onClick={close}>Cancel</Button>
      {back && <Button variant="ghost" onClick={back}>Back</Button>}
      <Button onClick={confirm} disabled={!valid}>{action}</Button>
    </div>
  </div>
}

export function EntranceOverlay({ canvas, zoom }: { canvas: EntranceCanvas; zoom: number }) {
  const { preview, point, reference } = canvas
  const { area, grid } = preview
  const blocked = useMemo(() => {
    const path: string[] = []
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        if (!grid.open(col, row)) path.push('M' + col * grid.cell.w + ' ' + row * grid.cell.h + 'h' + grid.cell.w + 'v' + grid.cell.h + 'h-' + grid.cell.w + 'Z')
      }
    }
    return path.join('')
  }, [grid])
  const valid = point && preview.valid(point)
  const radius = 8 / zoom
  return <svg width={area.w} height={area.h} className="absolute inset-0 z-20 cursor-crosshair">
    <path d={blocked} className="fill-alert/30" />
    {reference && <circle cx={reference.x} cy={reference.y} r={radius * 1.6}
      strokeWidth={2 / zoom} className="fill-none stroke-ink" />}
    {point && <circle cx={point.x} cy={point.y} r={radius} strokeWidth={2 / zoom}
      className={valid ? 'fill-accent stroke-ink' : 'fill-alert stroke-ink'} />}
  </svg>
}
