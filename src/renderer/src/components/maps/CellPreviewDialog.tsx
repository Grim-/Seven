import { LayerStack } from './LayerStack'
import { useEffect, useMemo, useState } from 'react'
import type { MapData } from '@shared/maps'
import { cellAt, type MapCell } from '@shared/game/geography'
import type { CellPreview } from '@shared/game/subdivision'
import { failed } from '../../lib/notify'
import { engine } from '../../lib/ipc'
import { Button, Modal, NumberField } from '../ui'

function pathFor(cell: MapCell): string {
  return [cell.outline, ...cell.holes].map(ring => 'M' + ring.map(p => p.x + ' ' + p.y).join('L') + 'Z').join('')
}

interface Props {
  map: MapData
  file?: string
  onClose: () => void
  onApply: (map: MapData) => void
}

export function CellPreviewDialog({ map, file, onClose, onApply }: Props) {
  const [spacing, setSpacing] = useState<number>()
  const [revision, setRevision] = useState(0)
  const [input, setInput] = useState<number>()
  const [preview, setPreview] = useState<CellPreview>()
  const [busy, setBusy] = useState(false)
  const [hover, setHover] = useState<MapCell | null>(null)
  useEffect(() => {
    let active = true
    setPreview(undefined)
    setHover(null)
    engine('maps.previewCells', { map, spacing, file }).then(result => {
      if (active) setPreview(result)
    }).catch(err => {
      failed('Could not preview map cells')(err)
      if (active) onClose()
    })
    return () => { active = false }
  }, [map, spacing, file, revision])

  const added = useMemo(() => new Set(preview?.added), [preview])
  const removed = useMemo(() => new Set(preview?.removed), [preview])
  const conflicts = useMemo(() => new Set(preview?.conflicts.flatMap(c => c.cells)), [preview])
  const paths = useMemo(() => preview?.subdivision.cells.map(cell => (
    <path key={cell.id} d={pathFor(cell)} fillRule="evenodd" vectorEffect="non-scaling-stroke"
      className={added.has(cell.id) ? 'stroke-accent' : 'stroke-ink'}
      fill="currentColor" fillOpacity={cell.domain === 'water' ? 0.32 : 0.06} />
  )), [preview, added])
  const spacingChanged = input !== undefined && input !== preview?.subdivision.parameters.spacing
  const apply = async () => {
    if (!preview || busy || conflicts.size) return
    setBusy(true)
    try {
      const subdivision = preview.subdivision
      const saved = file
        ? await engine('maps.import', { path: file, map: map.id, spacing: subdivision.parameters.spacing })
        : await engine('maps.save', { map: { ...map, subdivision } })
      onApply(saved)
    } catch (err) {
      failed('Could not apply map cells')(err)
      setBusy(false)
    }
  }
  return (
    <Modal open wide title="Voronoi cells" onClose={() => { if (!busy) onClose() }}
      footer={<>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button size="sm" disabled={busy || !preview || spacingChanged || conflicts.size > 0} onClick={() => void apply()}>
          {file ? 'Import map' : 'Apply cells'}
        </Button>
      </>}>
      {!preview ? <p className="text-dim">Generating cells…</p> : (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span>Spacing (px)</span>
            <NumberField className="w-20" min={1} step={1} value={input ?? preview.subdivision.parameters.spacing}
              onChange={value => { if (value && !busy) setInput(Math.max(1, Math.round(value))) }} />
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => {
              setSpacing(input ?? preview.subdivision.parameters.spacing)
              setRevision(n => n + 1)
            }}>Rebuild preview</Button>
            <span>{preview.subdivision.cells.length} cells</span>
            <span className="text-accent">{added.size} new</span>
            <span className="text-dim">{removed.size} removed (dashed)</span>
          </div>
          <svg viewBox={['0 0', preview.size.w, preview.size.h].join(' ')}
            className="h-[48vh] w-full tone-well-80 text-accent"
            onPointerLeave={() => setHover(null)}
            onPointerMove={e => {
              const transform = e.currentTarget.getScreenCTM()
              if (!transform) return
              const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse())
              setHover(cellAt({ ...map, subdivision: preview.subdivision }, point))
            }}>
            {!file && (
              <foreignObject width={preview.size.w} height={preview.size.h} className="pointer-events-none">
                <div className="relative h-full w-full overflow-hidden opacity-65">
                  <LayerStack map={map} />
                </div>
              </foreignObject>
            )}
            {paths}
            {map.subdivision?.cells.filter(c => removed.has(c.id)).map(c => (
              <path key={c.id} d={pathFor(c)} fill="none" strokeDasharray="4 3" vectorEffect="non-scaling-stroke"
                className={conflicts.has(c.id) ? 'stroke-alert' : 'stroke-dim'} />
            ))}
            {hover && <path d={pathFor(hover)} fillRule="evenodd" className="fill-accent/40 stroke-ink" vectorEffect="non-scaling-stroke" />}
          </svg>
          <span className="text-dim">{hover ? hover.id : 'Hover a cell to inspect its terrain and ID. Water is shaded.'}</span>
          {conflicts.size > 0 && <div className="max-h-28 overflow-auto text-alert">
            <p>These painted cells would be removed. Clear their assignments before applying.</p>
            {preview.conflicts.map(c => <p key={JSON.stringify([c.world, c.region])}>{c.world} · {c.region} · {c.cells.length} cells</p>)}
          </div>}
        </div>
      )}
    </Modal>
  )
}
