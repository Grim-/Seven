import { useMemo, useState, type MouseEvent } from 'react'
import { Shield } from 'lucide-react'
import { frameLines, withBoxLines } from '@shared/boxEdit'
import { cleanCollisionBox, type CollisionBox, type ObjectLayerData } from '@shared/maps'
import type { Bounds } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { VectorField, openMenu } from '../ui'
import { MapPicture } from '../pictures/MapPicture'
import { EditableBox } from '../space/EditableBox'
import { useGameCatalog } from '../game/useGameCatalog'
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
 * drawn art), scrub its exact X/Y & W/H bounds, or fit it in one click.
 */
export function CollisionFootprintEditor({
  object,
  onChange,
  hidePreview = false
}: {
  object: Pick<ObjectLayerData, 'image' | 'name' | 'size' | 'collision' | 'collisionBox'>
  onChange: (collisionBox: CollisionBox | undefined) => void
  /** Omit the miniature preview box when a full-viewport interactive stage is right beside this inspector. */
  hidePreview?: boolean
}) {
  const [live, setLive] = useState<Bounds | null>(null)
  const snap = useFootprintSnap(object.image)
  const box = live ?? object.collisionBox ?? FULL
  const type = useGameCatalog()?.collisionType(object.collision ?? '')
  const walkable = type?.passage === 'passable'
  const aspect = object.size.w > 0 && object.size.h > 0 ? Math.max(0.5, Math.min(2, object.size.w / object.size.h)) : 1
  const previewW = aspect >= 1 ? 92 : Math.round(92 * aspect)
  const previewH = aspect <= 1 ? 92 : Math.round(92 / aspect)
  const commit = (next: Bounds) => onChange(cleanCollisionBox(next))
  const fits = footprintFits(object.image, object.collisionBox, onChange)
  const pxW = Math.round(box.w * object.size.w)
  const pxH = Math.round(box.h * object.size.h)

  const menu = (e: MouseEvent) => {
    e.preventDefault()
    openMenu(e, 'Footprint', fits)
  }

  const vectors = (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {fits.map((f) => (
          <button
            key={f.label}
            type="button"
            disabled={f.disabled}
            title={f.label}
            onClick={() => f.onSelect?.()}
            className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/55 tone-well-70 px-1.5 font-ui text-[10px] font-semibold text-dim transition-colors hover:border-accent hover:text-ink disabled:cursor-default disabled:opacity-35"
          >
            {f.icon && <span className="flex h-3 w-3 items-center justify-center [&>svg]:h-3 [&>svg]:w-3">{f.icon}</span>}
            <span>{f.label}</span>
          </button>
        ))}
      </div>
      <VectorField
        dense
        linkable={false}
        value={[Math.round(box.x * 100), Math.round(box.y * 100)]}
        labels={['X', 'Y']}
        min={0}
        max={96}
        step={1}
        unit="%"
        defaultValue={[0, 0]}
        onChange={([x, y]) => commit({ ...box, x: Math.max(0, Math.min(0.96, x / 100)), y: Math.max(0, Math.min(0.96, y / 100)) })}
      />
      <VectorField
        dense
        linkable={false}
        value={[Math.round(box.w * 100), Math.round(box.h * 100)]}
        labels={['W', 'H']}
        min={4}
        max={100}
        step={1}
        unit="%"
        defaultValue={[100, 100]}
        onChange={([w, h]) => commit({ ...box, w: Math.max(0.04, Math.min(1, w / 100)), h: Math.max(0.04, Math.min(1, h / 100)) })}
      />
    </div>
  )

  return (
    <div onContextMenu={menu} className="flex select-none flex-col gap-1.5 border border-line/55 tone-well-50 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-label text-[10px] font-bold caps-10 text-dim">
          <Shield className="h-3 w-3 text-accent" />
          {type ? `${type.label} footprint` : 'Footprint'}
        </span>
        <span className="font-data text-[10px] text-faint" title="Footprint coverage (% of sprite and pixel size)">
          {Math.round(box.w * 100)}%×{Math.round(box.h * 100)}% · {pxW}×{pxH}px
        </span>
      </div>

      {hidePreview ? (
        vectors
      ) : (
        <div className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-2 phone:grid-cols-1">
          <div className="flex h-[104px] w-[104px] items-center justify-center border border-line/60 tone-panel-90 p-1.5 phone:w-full">
            <div style={{ width: `${previewW}px`, height: `${previewH}px` }} className="relative border border-dashed border-line/50 tone-well-80">
              {object.image && <MapPicture image={object.image} alt={object.name} className="pointer-events-none h-full w-full object-fill" />}
              <EditableBox
                box={box}
                extent={UNIT}
                selected
                options={{ within: FULL, min: 0.04 }}
                snap={snap}
                onLive={setLive}
                onCommit={commit}
                onMenu={menu}
                title="Drag to move · handles to shape · Alt: free placement · right-click for quick fits"
                className={cn('border-2', walkable ? 'border-ok bg-ok/25' : 'border-alert bg-alert/25')}
              />
            </div>
          </div>
          {vectors}
        </div>
      )}
    </div>
  )
}
