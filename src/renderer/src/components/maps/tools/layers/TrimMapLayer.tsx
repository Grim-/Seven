import { useState } from 'react'
import { areaBounds, areaShared, type TileArea } from '@shared/mapLayers'
import { mapBounds, spaceArea } from '@shared/maps'
import type { Bounds } from '@shared/shapes'
import { failed } from '../../../../lib/notify'
import { boxSvg } from '../../../space/boxFrame'
import { liveTrim, proposeTrim, sizeText, type TrimOptions, type TrimToolHost } from '../trimMap'
import { useToolSurface, type SurfaceSpot } from '../ToolSurface'

const boxPath = ({ x, y, w, h }: Bounds): string => `M${x} ${y}h${w}v${h}h${-w}Z`

/** The tiles a drag covers, both ends included. */
const dragged = (a: SurfaceSpot, b: SurfaceSpot): TileArea => ({
  column: Math.min(a.col, b.col),
  row: Math.min(a.row, b.row),
  columns: Math.abs(b.col - a.col) + 1,
  rows: Math.abs(b.row - a.row) + 1
})

/** Drag the box to keep: what would go is shaded, and what would be left off the map is ringed, until applied or dropped. */
export function TrimMapLayer({ host, opts, setOpts }: { host: TrimToolHost; opts: TrimOptions; setOpts(patch: Partial<TrimOptions>): void }) {
  const surface = useToolSurface(host)
  const [drag, setDrag] = useState<{ a: SurfaceSpot; b: SurfaceSpot } | null>(null)
  const proposal = liveTrim(host, opts)
  const { tile } = host.map
  const picked = drag ? areaShared(spaceArea(host.map), dragged(drag.a, drag.b)) : (proposal?.plan.area ?? null)
  const kept = picked && areaBounds(picked, tile)
  const left = drag ? [] : (proposal?.plan.outside ?? [])

  return surface.render(
    {
      down: (_e, at) => setDrag({ a: at, b: at }),
      move: (_e, at) => {
        if (!drag) return
        if (at.col !== drag.b.col || at.row !== drag.b.row) setDrag({ ...drag, b: at })
        const area = areaShared(spaceArea(host.map), dragged(drag.a, at))
        surface.cursor.badge(area ? sizeText(area) : undefined, at.point.x, at.point.y)
      },
      up: (_e, at) => {
        if (!drag) return
        setDrag(null)
        surface.cursor.badge(undefined, 0, 0)
        // A plain click picks nothing: a map one tile big is never what it means.
        if (at.col === drag.a.col && at.row === drag.a.row) return
        proposeTrim(host, dragged(drag.a, at))
          .then((next) => setOpts({ proposal: next }))
          .catch(failed('Could not work out the trim'))
      },
      dropGesture: () => {
        if (drag) {
          setDrag(null)
          surface.cursor.badge(undefined, 0, 0)
          return true
        }
        if (!proposal) return false
        setOpts({ proposal: null })
        return true
      }
    },
    'border-transparent',
    kept && (
      <svg {...boxSvg(surface.area)} className="pointer-events-none absolute max-w-none" fill="none">
        <path d={boxPath(mapBounds(host.map)) + boxPath(kept)} fillRule="evenodd" className="fill-alert/20" />
        <path d={boxPath(kept)} className="stroke-accent" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
        {left.map(({ box }, i) =>
          box.w > 0 && box.h > 0 ? (
            <path key={i} d={boxPath(box)} className="stroke-alert" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          ) : (
            <circle key={i} cx={box.x} cy={box.y} r={tile.w / 2} className="stroke-alert" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          )
        )}
      </svg>
    )
  )
}
