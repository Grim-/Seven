import { useEffect, useMemo, useState } from 'react'
import { boundsShared, type Point } from '@shared/shapes'
import { mapBounds } from '@shared/maps'
import { completeMapOf } from '@shared/mapLayers/completeMap'
import { MapCells } from '@shared/game/cells/MapCells'
import { missingCellAreas } from '@shared/game/cells/missingCells'
import { boxSvg } from '../../../space/boxFrame'
import { withCellEdit } from '@shared/game/cells/mapCellEdits'
import { livePreview, previewRegenerate, type CellEditHost, type RegenerateOptions } from '../cellTools'
import { useToolSurface } from '../ToolSurface'
import { CellMarks } from './CellMarks'

/** Drag an area to see its cells remade; the old cells show dashed under the new ones until applied or dropped. */
export function RegenerateCellsLayer({ host, opts, setOpts }: { host: CellEditHost; opts: RegenerateOptions; setOpts(patch: Partial<RegenerateOptions>): void }) {
  const surface = useToolSurface(host)
  const [drag, setDrag] = useState<{ a: Point; b: Point } | null>(null)
  const preview = livePreview(host, opts)
  const edit = preview?.edit ?? null
  const { preview: asked } = opts
  // What a preview had loaded is let go once it is applied, dropped or replaced, or the tool is left.
  useEffect(() => asked?.release, [asked])

  const { old, made } = useMemo(() => {
    if (!edit) return { old: [], made: [] }
    const before = MapCells.of(host.map)
    const after = MapCells.of(withCellEdit(host.map, edit))
    return {
      old: edit.removed.flatMap((id) => before.find(id) ?? []),
      made: edit.made.flatMap((id) => after.find(id) ?? [])
    }
  }, [edit, host.map])

  // Ground with no cells yet, marked a chunk at a time where it is loaded.
  const { layers, cells, area } = completeMapOf(host.map, host.map.space)
  const bare = useMemo(() => {
    if (edit || !host.terrainSource) return []
    const map = host.map
    const within = mapBounds(map)
    return missingCellAreas(map, host.terrainSource).flatMap((chunk) => boundsShared(chunk, within) ?? [])
  }, [layers, cells, area, edit, host.terrainSource])

  const box = drag && {
    x: Math.min(drag.a.x, drag.b.x),
    y: Math.min(drag.a.y, drag.b.y),
    w: Math.abs(drag.b.x - drag.a.x),
    h: Math.abs(drag.b.y - drag.a.y)
  }
  const picked = box ?? preview?.area ?? null

  return surface.render(
    {
      down: (_e, { point }) => setDrag({ a: point, b: point }),
      move: (_e, { point }) => {
        if (drag) setDrag({ ...drag, b: point })
      },
      up: () => {
        if (!box) return
        setDrag(null)
        if (box.w > 0 && box.h > 0) previewRegenerate(host, box, setOpts)
      },
      dropGesture: () => {
        if (drag) {
          setDrag(null)
          return true
        }
        if (!preview) return false
        setOpts({ preview: null })
        return true
      }
    },
    'border-transparent',
    <>
      {bare.length > 0 && (
        <svg {...boxSvg(surface.area)} className="pointer-events-none absolute max-w-none" fill="none">
          {bare.map((b) => (
            <rect key={`${b.x},${b.y}`} x={b.x} y={b.y} width={b.w} height={b.h} className="fill-alert/10 stroke-alert/50" strokeWidth={1.5} strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      )}
      <CellMarks area={surface.area} cells={old} className="stroke-alert/70" dashed />
      <CellMarks area={surface.area} cells={made} className="fill-accent/10 stroke-accent">
        {picked && <rect x={picked.x} y={picked.y} width={picked.w} height={picked.h} className="fill-accent/5 stroke-accent" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
      </CellMarks>
    </>
  )
}
