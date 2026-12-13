import { useRef, useState } from 'react'
import { Maximize, Scan, Shield, SquareDashedBottom } from 'lucide-react'
import type { CollisionBox, ObjectLayerData } from '@shared/maps'
import { assetUrl, useAsset } from '../../store/data'
import { failed } from '../../lib/notify'
import { cn } from '../../lib/cn'
import { Button, VectorField } from '../ui'

const FULL_BOX: CollisionBox = { x: 0, y: 0, w: 1, h: 1 }
const MIN_FRAC = 0.04

type DragHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'

const HANDLES: { id: Exclude<DragHandle, 'move'>; cls: string; cursor: string }[] = [
  { id: 'nw', cls: '-left-1.5 -top-1.5', cursor: 'cursor-nwse-resize' },
  { id: 'n', cls: 'left-1/2 -top-1.5 -translate-x-1/2', cursor: 'cursor-ns-resize' },
  { id: 'ne', cls: '-right-1.5 -top-1.5', cursor: 'cursor-nesw-resize' },
  { id: 'e', cls: '-right-1.5 top-1/2 -translate-y-1/2', cursor: 'cursor-ew-resize' },
  { id: 'se', cls: '-right-1.5 -bottom-1.5', cursor: 'cursor-nwse-resize' },
  { id: 's', cls: 'left-1/2 -bottom-1.5 -translate-x-1/2', cursor: 'cursor-ns-resize' },
  { id: 'sw', cls: '-left-1.5 -bottom-1.5', cursor: 'cursor-nesw-resize' },
  { id: 'w', cls: '-left-1.5 top-1/2 -translate-y-1/2', cursor: 'cursor-ew-resize' }
]

/**
 * Computes the tight normalized (0..1) bounding box of non-transparent pixels in an image.
 */
export function measureAlphaBounds(url: string, alphaThreshold = 16): Promise<CollisionBox | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const maxDim = 256
        const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight))
        const w = Math.max(1, Math.round(img.naturalWidth * scale))
        const h = Math.max(1, Math.round(img.naturalHeight * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        const { data } = ctx.getImageData(0, 0, w, h)
        let minX = w
        let minY = h
        let maxX = -1
        let maxY = -1
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const a = data[(y * w + x) * 4 + 3]
            if (a > alphaThreshold) {
              if (x < minX) minX = x
              if (x > maxX) maxX = x
              if (y < minY) minY = y
              if (y > maxY) maxY = y
            }
          }
        }
        if (maxX < minX || maxY < minY) {
          resolve(null)
          return
        }
        const bx = Math.max(0, minX / w)
        const by = Math.max(0, minY / h)
        const bw = Math.max(MIN_FRAC, Math.min(1 - bx, (maxX - minX + 1) / w))
        const bh = Math.max(MIN_FRAC, Math.min(1 - by, (maxY - minY + 1) / h))
        resolve({ x: round3(bx), y: round3(by), w: round3(bw), h: round3(bh) })
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function toBaseFootprint(tight: CollisionBox): CollisionBox {
  const baseH = Math.max(0.08, round3(tight.h * 0.45))
  const baseY = round3(Math.min(1 - baseH, tight.y + tight.h - baseH))
  const insetX = round3(tight.w * 0.08)
  const baseX = round3(Math.min(1 - 0.08, tight.x + insetX))
  const baseW = Math.max(0.08, round3(tight.w - insetX * 2))
  return { x: baseX, y: baseY, w: baseW, h: baseH }
}

/**
 * Direct-manipulation visual collision footprint editor for map objects & places.
 * Drag the box interior to move or any of the 8 edge/corner handles directly on the sprite preview
 * to shape the exact impassable/bridge footprint without blocking transparent PNG margins.
 */
export function CollisionFootprintEditor({
  object,
  onChange
}: {
  object: ObjectLayerData
  onChange: (collisionBox: CollisionBox | undefined) => void
}) {
  const [measuring, setMeasuring] = useState(false)
  const [dragBox, setDragBox] = useState<CollisionBox | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const asset = useAsset(object.image)
  const imgUrl = asset ? assetUrl(asset) : object.image
  const box = dragBox ?? object.collisionBox ?? FULL_BOX
  const isBridge = object.collision === 'bridge'

  const commitBox = (next: CollisionBox) => {
    const w = round3(Math.max(MIN_FRAC, Math.min(1, next.w)))
    const h = round3(Math.max(MIN_FRAC, Math.min(1, next.h)))
    const x = round3(Math.max(0, Math.min(1 - w, next.x)))
    const y = round3(Math.max(0, Math.min(1 - h, next.y)))
    if (x <= 0.002 && y <= 0.002 && w >= 0.998 && h >= 0.998) {
      onChange(undefined)
    } else {
      onChange({ x, y, w, h })
    }
  }

  const startHandleDrag = (e: React.PointerEvent, handle: DragHandle) => {
    e.preventDefault()
    e.stopPropagation()
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const startX = e.clientX
    const startY = e.clientY
    const origin = { ...(object.collisionBox ?? FULL_BOX) }
    const right0 = origin.x + origin.w
    const bottom0 = origin.y + origin.h
    let latest: CollisionBox = origin

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / rect.width
      const dy = (ev.clientY - startY) / rect.height

      if (handle === 'move') {
        const nx = Math.max(0, Math.min(1 - origin.w, origin.x + dx))
        const ny = Math.max(0, Math.min(1 - origin.h, origin.y + dy))
        latest = { x: round3(nx), y: round3(ny), w: origin.w, h: origin.h }
      } else {
        let left = origin.x
        let top = origin.y
        let right = right0
        let bottom = bottom0

        if (handle.includes('w')) left = Math.max(0, Math.min(right0 - MIN_FRAC, origin.x + dx))
        if (handle.includes('e')) right = Math.min(1, Math.max(origin.x + MIN_FRAC, right0 + dx))
        if (handle.includes('n')) top = Math.max(0, Math.min(bottom0 - MIN_FRAC, origin.y + dy))
        if (handle.includes('s')) bottom = Math.min(1, Math.max(origin.y + MIN_FRAC, bottom0 + dy))

        latest = {
          x: round3(left),
          y: round3(top),
          w: round3(right - left),
          h: round3(bottom - top)
        }
      }
      setDragBox(latest)
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setDragBox(null)
      commitBox(latest)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const applyPreset = async (mode: 'tight' | 'base' | 'full') => {
    if (mode === 'full') {
      onChange(undefined)
      return
    }
    if (!imgUrl) return
    setMeasuring(true)
    try {
      const tight = await measureAlphaBounds(imgUrl)
      if (!tight) {
        commitBox(mode === 'base' ? { x: 0.15, y: 0.55, w: 0.7, h: 0.4 } : FULL_BOX)
        return
      }
      commitBox(mode === 'base' ? toBaseFootprint(tight) : tight)
    } catch (err) {
      failed('Could not measure sprite bounds')(err)
    } finally {
      setMeasuring(false)
    }
  }

  const aspect = object.size.w > 0 && object.size.h > 0 ? object.size.w / object.size.h : 1

  return (
    <div className="flex flex-col gap-2 border border-line/60 tone-well-60 p-2.5 select-none">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-label text-[10px] font-bold caps-10 text-dim">
          <Shield className="h-3 w-3 text-accent" />
          {isBridge ? 'Walkable Bridge Footprint' : 'Collision Footprint'}
        </span>
        <span className="font-data text-[10px] text-faint">
          {Math.round(box.w * 100)}% × {Math.round(box.h * 100)}%
        </span>
      </div>

      {/* 1-Click Presets */}
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="secondary"
          disabled={measuring}
          onClick={() => void applyPreset('base')}
          title="Fit collision tightly to the lower building base so characters can walk up to doorways"
        >
          <SquareDashedBottom className="h-3 w-3" />
          Building Base
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={measuring}
          onClick={() => void applyPreset('tight')}
          title="Trim transparent PNG margins automatically"
        >
          <Scan className="h-3 w-3" />
          Auto-Fit Art
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={measuring || !object.collisionBox}
          onClick={() => void applyPreset('full')}
          title="Reset to full sprite frame"
        >
          <Maximize className="h-3 w-3" />
          Full
        </Button>
      </div>

      {/* Direct-Manipulation Draggable Sprite Footprint Stage */}
      <div className="flex justify-center border border-line/60 tone-panel-90 p-2">
        <div
          ref={stageRef}
          style={{ aspectRatio: String(Math.max(0.4, Math.min(2.5, aspect))) }}
          className="relative h-40 max-w-full border border-dashed border-line/50 tone-well-80"
        >
          {imgUrl && (
            <img
              src={imgUrl}
              alt={object.name}
              draggable={false}
              className="pointer-events-none h-full w-full object-fill select-none"
            />
          )}

          {/* Draggable & Resizable Footprint Box */}
          <div
            onPointerDown={(e) => startHandleDrag(e, 'move')}
            title="Drag to move footprint · Drag handles to resize"
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w * 100}%`,
              height: `${box.h * 100}%`
            }}
            className={cn(
              'absolute cursor-move border-2 touch-none',
              isBridge
                ? 'border-ok bg-ok/25 hover:bg-ok/30'
                : 'border-alert bg-alert/25 hover:bg-alert/30'
            )}
          >
            {HANDLES.map((h) => (
              <div
                key={h.id}
                onPointerDown={(e) => startHandleDrag(e, h.id)}
                className={cn(
                  'absolute h-3 w-3 border border-bg shadow-sm touch-none',
                  isBridge ? 'bg-ok' : 'bg-alert',
                  h.cls,
                  h.cursor
                )}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Fine Numeric Scrubbers */}
      <div className="grid grid-cols-2 gap-1.5">
        <VectorField
          value={[Math.round(box.x * 100), Math.round(box.y * 100)]}
          labels={['X', 'Y']}
          min={0}
          max={96}
          step={1}
          unit="%"
          onChange={([nx, ny]) => commitBox({ ...box, x: nx / 100, y: ny / 100 })}
        />
        <VectorField
          value={[Math.round(box.w * 100), Math.round(box.h * 100)]}
          labels={['W', 'H']}
          min={4}
          max={100}
          step={1}
          unit="%"
          onChange={([nw, nh]) => commitBox({ ...box, w: nw / 100, h: nh / 100 })}
        />
      </div>
    </div>
  )
}
