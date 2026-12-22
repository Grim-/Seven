import { useMemo, useState } from 'react'
import { Shield } from 'lucide-react'
import { frameLines, withBoxLines } from '@shared/boxEdit'
import { cleanCollisionBox, type CollisionBox, type ObjectLayerData } from '@shared/maps'
import type { Bounds } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { ActionBar, VectorField } from '../ui'
import { MapPicture } from '../pictures/MapPicture'
import { EditableBox } from '../space/EditableBox'
import { footprintFits, useOpaqueBounds } from './footprintFits'

const FULL: Bounds = { x: 0, y: 0, w: 1, h: 1 }
const UNIT = { w: 1, h: 1 }

/** Where a footprint's edges snap: the picture's edges and centre, and the edges of its drawn art. */
export function useFootprintSnap(image: string) {
  const art = useOpaqueBounds(image)
  return useMemo(() => withBoxLines(frameLines(FULL), art ? [art] : []), [art])
}

/**
 * A picture's collision footprint: drag it on the picture, shape it by its handles (snapping to the
 * drawn art), or fit it in one click.
 */
export function CollisionFootprintEditor({ object, onChange }: { object: Pick<ObjectLayerData, 'image' | 'name' | 'size' | 'collision' | 'collisionBox'>; onChange: (collisionBox: CollisionBox | undefined) => void }) {
  const [live, setLive] = useState<Bounds | null>(null)
  const snap = useFootprintSnap(object.image)
  const box = live ?? object.collisionBox ?? FULL
  const bridge = object.collision === 'bridge'
  const aspect = object.size.w > 0 && object.size.h > 0 ? object.size.w / object.size.h : 1
  const commit = (next: Bounds) => onChange(cleanCollisionBox(next))

  return (
    <div className="flex select-none flex-col gap-2 border border-line/60 tone-well-60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-label text-[10px] font-bold caps-10 text-dim">
          <Shield className="h-3 w-3 text-accent" />
          {bridge ? 'Bridge footprint' : 'Footprint'}
        </span>
        <span className="font-data text-[10px] text-faint">
          {Math.round(box.w * 100)}% × {Math.round(box.h * 100)}%
        </span>
      </div>
      <ActionBar items={footprintFits(object.image, object.collisionBox, onChange)} />
      <div className="flex justify-center border border-line/60 tone-panel-90 p-2">
        <div style={{ aspectRatio: String(Math.max(0.4, Math.min(2.5, aspect))) }} className="relative h-40 max-w-full border border-dashed border-line/50 tone-well-80">
          {object.image && <MapPicture image={object.image} alt={object.name} className="pointer-events-none h-full w-full object-fill" />}
          <EditableBox
            box={box}
            extent={UNIT}
            selected
            options={{ within: FULL, min: 0.04 }}
            snap={snap}
            onLive={setLive}
            onCommit={commit}
            title="Drag to move · handles to shape · Alt: no snapping"
            className={cn('border-2', bridge ? 'border-ok bg-ok/25' : 'border-alert bg-alert/25')}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <VectorField value={[Math.round(box.x * 100), Math.round(box.y * 100)]} labels={['X', 'Y']} min={0} max={96} step={1} unit="%" onChange={([x, y]) => commit({ ...box, x: x / 100, y: y / 100 })} />
        <VectorField value={[Math.round(box.w * 100), Math.round(box.h * 100)]} labels={['W', 'H']} min={4} max={100} step={1} unit="%" onChange={([w, h]) => commit({ ...box, w: w / 100, h: h / 100 })} />
      </div>
    </div>
  )
}
