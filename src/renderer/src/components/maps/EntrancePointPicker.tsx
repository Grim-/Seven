import { useEffect, useMemo, useLayoutEffect, type ReactNode } from 'react'
import { tilesInView } from '@shared/mapLayers'
import { boxSvg } from '../space/boxFrame'
import { useViewArea } from '../space/viewZoom'
import type { MapData, MapLayerData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { Button } from '../ui'
import { usePreviewReads, type PointPreview } from './pointPreview'

/** The map layers a point can be put in, when it can go in any of them: the whole map, and going to one. */
export interface EntranceSpaces {
  map: MapData
  pick: (layer: MapLayerData) => void
}

export interface EntranceCanvas {
  preview: PointPreview
  spaces?: EntranceSpaces
  point?: Point
  reference?: Point
  change: (point: Point) => void
  close: () => void
}

export type ShowEntranceCanvas = (canvas: EntranceCanvas | null) => void

export function EntrancePointPicker({ preview, spaces, label, point, reference, change, close, confirm, back, action, maps, show }: EntranceCanvas & {
  show: ShowEntranceCanvas
  label: string
  confirm: () => void
  back?: () => void
  action: string
  maps?: ReactNode
}) {
  useLayoutEffect(() => {
    show({ preview, spaces, point, reference, change, close })
    return () => show(null)
  }, [show, preview, spaces, point, reference?.x, reference?.y])
  usePreviewReads(preview)
  const valid = point && preview.valid(point)
  return <div className="flex flex-col gap-2 border-y border-line py-2">
    <strong>{label} · {preview.map.name} · {preview.map.layers[0]?.name}</strong>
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
  const { area } = preview
  // The ground in view is read as it comes into view.
  const view = useViewArea()
  useEffect(() => {
    if (view) preview.see(tilesInView(view, preview.map.tile))
  }, [preview, view])
  const reads = usePreviewReads(preview)
  const blocked = useMemo(() => preview.blockedPath(), [preview, reads])
  const valid = point && preview.valid(point)
  const radius = 8 / zoom
  return <svg {...boxSvg(area)} className="absolute z-20 cursor-crosshair">
    <path d={blocked} className="fill-alert/30" />
    {reference && <circle cx={reference.x} cy={reference.y} r={radius * 1.6}
      strokeWidth={2 / zoom} className="fill-none stroke-ink" />}
    {point && <circle cx={point.x} cy={point.y} r={radius} strokeWidth={2 / zoom}
      className={valid ? 'fill-accent stroke-ink' : 'fill-alert stroke-ink'} />}
  </svg>
}
