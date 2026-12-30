import { Crosshair, ImagePlus } from 'lucide-react'
import type { LayerBase, PictureLayer } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { Button, ScrubNumber, VectorField } from '../ui'
import { failed } from '../../lib/notify'
import { pickMapPicture } from './addImageLayer'
import { useMapPointPick } from './mapPointPick'

export function PictureFields<T extends LayerBase & PictureLayer>({
  layer,
  onChange,
  center,
  showPictureButton = true
}: {
  layer: T
  onChange: (next: T) => void
  /** Map-space center used when arming click-to-place on the live canvas. */
  center?: Point
  showPictureButton?: boolean
}) {
  const armPick = useMapPointPick((s) => s.arm)
  const picture = () =>
    void pickMapPicture('a new picture')
      .then((picked) => picked && onChange({ ...layer, image: picked.asset.id, size: picked.size }))
      .catch(failed('Could not change the picture'))

  const effectiveCenter: Point = center ?? {
    x: Math.round(layer.offset.x + (layer.size.w * layer.scale) / 2),
    y: Math.round(layer.offset.y + (layer.size.h * layer.scale) / 2)
  }

  const pickSpotOnMap = () => {
    armPick({
      label: `${layer.name || 'object'} position`,
      origin: effectiveCenter,
      onPick: (at) =>
        onChange({
          ...layer,
          offset: {
            x: Math.round(at.x - (layer.size.w * layer.scale) / 2),
            y: Math.round(at.y - (layer.size.h * layer.scale) / 2)
          }
        })
    })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <VectorField
          value={[Math.round(layer.offset.x), Math.round(layer.offset.y)]}
          labels={['X', 'Y']}
          min={-2048}
          max={4096}
          step={1}
          unit="px"
          linkable={false}
          onChange={([x, y]) => onChange({ ...layer, offset: { x: Math.round(x), y: Math.round(y) } })}
          className="min-w-0 flex-1"
        />
        <Button
          size="sm"
          variant="secondary"
          icon={<Crosshair className="h-3.5 w-3.5 text-accent" />}
          onClick={pickSpotOnMap}
          title="Click directly on the map to place here"
        >
          Map
        </Button>
        {showPictureButton && (
          <Button size="sm" variant="ghost" icon={<ImagePlus className="h-3.5 w-3.5" />} onClick={picture} title="Swap picture">
            Art
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1">
        <ScrubNumber
          label="Scale"
          value={Number(layer.scale.toFixed(2))}
          min={0.1}
          max={4}
          step={0.05}
          defaultValue={1}
          unit="×"
          title="Base size multiplier · drag to scrub or click to type (on map: drag corner)"
          onChange={(scale) => onChange({ ...layer, scale: Math.max(0.01, scale) })}
        />
        <ScrubNumber
          label="Cam Scale"
          value={Math.round((layer.zoomScale ?? 0) * 100)}
          min={-100}
          max={100}
          step={5}
          defaultValue={0}
          unit="%"
          title="Camera zoom scaling · 0% = fixed world size · +50%..+100% keeps landmarks/towns visible when zoomed out · -% shrinks local props faster when zoomed out"
          onChange={(pct) => {
            const v = Math.round(Math.max(-100, Math.min(100, pct))) / 100
            onChange({ ...layer, ...(v !== 0 ? { zoomScale: v } : { zoomScale: undefined }) })
          }}
        />
        <ScrubNumber
          label="Turn"
          value={Math.round(layer.rotation)}
          min={0}
          max={359}
          step={1}
          defaultValue={0}
          unit="°"
          title="Rotation in degrees · drag to scrub or click to type (on map: drag top dot, Shift for free angle)"
          onChange={(rotation) => onChange({ ...layer, rotation: ((Math.round(rotation) % 360) + 360) % 360 })}
        />
        <ScrubNumber
          label="Alpha"
          value={Math.round(layer.opacity * 100)}
          min={0}
          max={100}
          step={5}
          defaultValue={100}
          unit="%"
          title="Opacity percentage"
          onChange={(pct) => onChange({ ...layer, opacity: Math.max(0, Math.min(1, pct / 100)) })}
        />
      </div>
    </div>
  )
}
