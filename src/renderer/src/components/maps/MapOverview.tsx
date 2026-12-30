import { memo, useMemo, useRef, useSyncExternalStore, type PointerEvent } from 'react'
import type { HeldMap } from '@shared/mapLayers'
import { overviewLevels } from '@shared/mapLayers/overview'
import { mapBounds, spaceArea, type MapSpace } from '@shared/maps'
import type { Bounds, Point } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { OverviewPictures } from './OverviewPictures'
import { FarMapPicture } from './FarMapPicture'
import { ViewArea, ViewZoom } from '../space/viewZoom'
import type { SteeredCamera } from '../space/ViewCamera'

/** The longest side of the minimap, in screen pixels. */
const MINIMAP_PX = 160

/** Whether this map layer has a minimap: any size does, once it has tiles and a stored overview to draw it from. */
export function needsOverview(held: HeldMap, space: MapSpace): boolean {
  const { columns, rows } = spaceArea(space)
  return Boolean(held.overview) && columns > 0 && rows > 0
}

/** The minimap in the corner of a live map (beside its zoom buttons), for a map of any size (`needsOverview`). */
export function LiveMapOverview({ held, space, camera }: { held: HeldMap; space: MapSpace; camera: SteeredCamera }) {
  if (!needsOverview(held, space)) return null
  return (
    <div className="absolute bottom-2.5 right-12 z-30 touch:right-16">
      <MapOverview held={held} space={space} camera={camera} />
    </div>
  )
}

/** Leaf component subscribing to `camera` so panning/zooming never re-renders `<MapOverview>` or `<OverviewPictures>`. */
const OverviewViewportBox = memo(function OverviewViewportBox({
  camera,
  whole,
  scale
}: {
  camera: SteeredCamera
  whole: Bounds
  scale: number
}) {
  const view = useSyncExternalStore(
    (fn) => camera.subscribe(fn),
    () => camera.view
  )
  const frame = camera.frame
  if (!view || !frame) return null
  const box = { x: -view.x / view.scale, y: -view.y / view.scale, w: frame.w / view.scale, h: frame.h / view.scale }
  return (
    <div
      className="pointer-events-none absolute border border-accent bg-accent/10"
      style={{ left: (box.x - whole.x) * scale, top: (box.y - whole.y) * scale, width: box.w * scale, height: box.h * scale }}
    />
  )
})

/**
 * The minimap of one map layer: drawn from its baked overview and far picture only (never its chunks), with the box of
 * what the map shows now. Dragging the box pans the map; clicking elsewhere eases the map there.
 * `side` is its longest side in screen pixels; `className` its frame.
 */
export function MapOverview({ held, space, camera, side = MINIMAP_PX, className = 'border border-line/60 tone-panel-85' }: { held: HeldMap; space: MapSpace; camera: SteeredCamera; side?: number; className?: string }) {
  const area = spaceArea(space)
  const whole = useMemo(() => mapBounds(space), [area, space.tile])
  const k = Math.min(side / whole.w, side / whole.h)
  const top = overviewLevels(area) - 1
  const drag = useRef<Point | null>(null)

  const currentBox = () => {
    const view = camera.view
    const frame = camera.frame
    return view && frame ? { x: -view.x / view.scale, y: -view.y / view.scale, w: frame.w / view.scale, h: frame.h / view.scale } : null
  }
  const at = (e: PointerEvent): Point => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: whole.x + (e.clientX - r.left) / k, y: whole.y + (e.clientY - r.top) / k }
  }
  const onDown = (e: PointerEvent) => {
    e.stopPropagation()
    const p = at(e)
    const box = currentBox()
    if (box && p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h) {
      drag.current = { x: p.x - (box.x + box.w / 2), y: p.y - (box.y + box.h / 2) }
      e.currentTarget.setPointerCapture(e.pointerId)
    } else camera.lookAt(p)
  }
  const onMove = (e: PointerEvent) => {
    const by = drag.current
    if (!by) return
    const p = at(e)
    camera.lookAt({ x: p.x - by.x, y: p.y - by.y }, undefined, false)
  }
  const onUp = () => {
    drag.current = null
  }

  return (
    <div
      title="Minimap: drag the box to look around, click to go there"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      style={{ width: whole.w * k, height: whole.h * k }}
      className={cn('relative cursor-pointer overflow-hidden touch:touch-none', className)}
    >
      <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${k}) translate(${-whole.x}px, ${-whole.y}px)` }}>
        <ViewZoom.Provider value={k}>
          <ViewArea.Provider value={whole}>
            <OverviewPictures held={held} space={space.space} level={top} reportGate={false} />
            <FarMapPicture map={space} />
          </ViewArea.Provider>
        </ViewZoom.Provider>
      </div>
      <OverviewViewportBox camera={camera} whole={whole} scale={k} />
    </div>
  )
}
