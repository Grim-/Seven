import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { tilesInView, type HeldMap } from '@shared/mapLayers'
import { OVERVIEW_PIXELS, overviewKeysOver, overviewLevels, overviewPlace } from '@shared/mapLayers/overview'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { useViewArea } from '../space/viewZoom'
import { useMapLoadGate } from './MapLoadGate'
import { useOverviewPictures } from './useOverviewPictures'

export const OverviewTileCanvas = memo(function OverviewTileCanvas({
  source,
  left,
  top,
  width,
  height
}: {
  source: HTMLCanvasElement
  left: number
  top: number
  width: number
  height: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const g = canvasRef.current?.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, OVERVIEW_PIXELS, OVERVIEW_PIXELS)
    g.imageSmoothingEnabled = false
    g.drawImage(source, 0, 0)
  }, [source])
  return (
    <canvas
      ref={canvasRef}
      width={OVERVIEW_PIXELS}
      height={OVERVIEW_PIXELS}
      className="pointer-events-none absolute block max-w-none [image-rendering:pixelated]"
      style={{ left, top, width, height, contain: 'strict' }}
    />
  )
})

/**
 * One space of a map seen from afar (or drawn as a seamless low-res underlayer while closer chunks stream in), drawn
 * from its stored overview (`held.overview`) at `level`: only the pictures over the view are read, each once, blitted
 * synchronously onto canvases so zero async `<img>` decode flash occurs.
 */
export function OverviewPictures({
  held,
  space,
  level,
  reportGate = true
}: {
  held: HeldMap
  space: string
  level: number
  /** False when rendered inside a minimap or as a post-curtain background underlayer. */
  reportGate?: boolean
}) {
  const view = useViewArea()
  const gate = useMapLoadGate()
  const map = held.outline
  const area = mapSpaces(map).find((l) => l.id === space)?.area
  const shown = area ? Math.min(level, overviewLevels(area) - 1) : level
  const keys = useMemo(() => (view && area ? overviewKeysOver(area, shown, tilesInView(view, map.tile)) : []), [view, area, shown, map.tile])
  const canvases = useOverviewPictures(held, space, shown, keys)
  const gateId = `overview:${space}:${shown}`

  useLayoutEffect(() => {
    if (!reportGate || !gate || gate.settled) return
    let done = 0
    for (const key of keys) if (canvases.has(key)) done++
    gate.reportLayer(gateId, done, keys.length)
  }, [reportGate, gate, gateId, keys, canvases])
  useLayoutEffect(() => () => {
    if (reportGate) gate?.removeLayer(gateId)
  }, [reportGate, gate, gateId])

  return (
    <div className="pointer-events-none absolute left-0 top-0">
      {keys.map((key) => {
        const source = canvases.get(key)
        if (!source) return null
        const { column, row, span } = overviewPlace(key, shown)
        return (
          <OverviewTileCanvas
            key={key}
            source={source}
            left={column * map.tile.w}
            top={row * map.tile.h}
            width={span * map.tile.w}
            height={span * map.tile.h}
          />
        )
      })}
    </div>
  )
}
