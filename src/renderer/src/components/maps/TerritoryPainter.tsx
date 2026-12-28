import { useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { MapCell } from '@shared/game/geography'
import type { HeldMap } from '@shared/mapLayers'
import { MapCells } from '@shared/game/cells/MapCells'
import { mapBounds, type MapData, type MapSpace } from '@shared/maps'
import { boxSvg, spotOver } from '../space/boxFrame'
import type { Point } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import { useEscapeLayer } from '../../lib/escape'
import { undoKeys, useKeyActions } from '../../store/keybinds'
import { failed } from '../../lib/notify'
import { Button, Toggle } from '../ui'
import { LiveMapCanvas } from './studio/LiveMapCanvas'
import { cellPath as outline } from './cells/cellPaths'
import { useCellsInView } from './cells/useCellsInView'
import { placeName } from './placeShapes'
import { useHeldLive } from './HeldLayers'

type Owners = Record<string, string>

interface Brush {
  label: string
  accepts: (owner: string | undefined, active: string) => boolean
  assign: (owners: Owners, id: string, active: string) => void
}
const claim: Brush['assign'] = (owners, id, active) => { owners[id] = active }
const brushes: Brush[] = [
  { label: 'Claim', accepts: owner => !owner, assign: claim },
  { label: 'Erase', accepts: (owner, active) => owner === active, assign: (owners, id) => { delete owners[id] } },
  { label: 'Transfer', accepts: (owner, active) => !!owner && owner !== active, assign: claim }
]

export interface PaintTarget {
  key: string
  name: string
  parent?: string
}

interface Props {
  /** The space painted (its cells). */
  map: MapSpace
  /** The map held a chunk at a time (its cells in view are loaded as it is looked over); `map` is what is held of it. */
  held?: HeldMap | null
  /** The map as held now (with `held`): its cells are painted as they are read. */
  live?: () => MapData
  owners: Owners
  regions: Record<string, WorldEntity>
  target: PaintTarget
  place: string
  enabled: (key: string) => boolean
  onCancel: () => void
  onApply: (owners: Owners) => Promise<void>
}

export function TerritoryPainter({ map: given, held, live, owners, regions, target, place, enabled, onCancel, onApply }: Props) {
  const map = useHeldLive(held, live, given.space) ?? given
  const pattern = useId()
  const [history, setHistory] = useState([owners])
  const [index, setIndex] = useState(0)
  const [brush, setBrush] = useState(brushes[0])
  const [highlight, setHighlight] = useState(false)
  const [hover, setHover] = useState<MapCell | null>(null)
  const [preview, setPreview] = useState<Owners | null>(null)
  const [busy, setBusy] = useState(false)
  const stroke = useRef<{ pointer: number; last: Point; next: Owners; changed: boolean } | null>(null)
  const base = history[index]
  const current = preview ?? base
  const active = target.key
  const area = mapBounds(map)
  const reader = MapCells.of(map)
  const cells = reader.all()
  const land = useMemo(() => cells.filter(c => c.domain === 'land'), [cells])
  const covered = land.filter(c => current[c.id]).length
  const owner = hover && base[hover.id]
  const canUndo = index > 0 && !preview && !busy
  const canRedo = index + 1 < history.length && !preview && !busy

  function cancelStroke() {
    stroke.current = null
    setPreview(null)
  }
  useEscapeLayer(!busy, () => stroke.current ? cancelStroke() : onCancel())
  useKeyActions(undoKeys({ canUndo, canRedo, undo: () => setIndex(i => i - 1), redo: () => setIndex(i => i + 1) }))

  const point = (e: PointerEvent<SVGSVGElement>) => spotOver(e.currentTarget, area, e)
  function sample(e: PointerEvent<SVGSVGElement>) {
    const at = point(e)
    setHover(reader.at(at))
    const drag = stroke.current
    if (!drag || drag.pointer !== e.pointerId) return
    let changed = false
    const touch = (p: Point) => {
      const cell = reader.at(p)
      if (!cell) return
      const old = drag.next[cell.id]
      if ((old && !enabled(old)) || !brush.accepts(old, active)) return
      brush.assign(drag.next, cell.id, active)
      changed = drag.changed = true
    }
    const cuts = reader.crossings(drag.last, at)
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i]
      touch({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    }
    touch(at)
    drag.last = at
    if (changed) setPreview({ ...drag.next })
  }
  const drawn = useCellsInView(map)
  const paths = useMemo(() => drawn.map(cell => ({ cell, d: outline(cell) })), [drawn])
  const shapes = useMemo(() => paths.map(({ cell, d }) => {
    const key = current[cell.id]
    const unclaimed = !key && highlight && cell.domain === 'land'
    return <path pointerEvents="all" key={cell.id} d={d} fillRule="evenodd" vectorEffect="non-scaling-stroke"
      className={key === active ? 'fill-accent/60 stroke-accent' : 'stroke-ink'}
      fill={key ? 'url(#' + pattern + ')' : 'currentColor'}
      fillOpacity={key || unclaimed ? 1 : 0.06} strokeDasharray={key ? undefined : '4 2'} />
  }), [paths, current, highlight, active, pattern])
  const apply = async () => {
    setBusy(true)
    try {
      const initial = history[0]
      const next = { ...owners }
      for (const id of new Set([...Object.keys(initial), ...Object.keys(base)])) {
        if (initial[id] === base[id]) continue
        if (owners[id] !== initial[id]) throw new Error('Ownership changed during editing. Reopen the territory before applying.')
        if (initial[id] && !enabled(initial[id])) throw new Error('A source Region is no longer active.')
        if (base[id]) next[id] = base[id]
        else delete next[id]
      }
      await onApply(next)
    }
    catch (err) {
      setBusy(false)
      failed('Could not save territory')(err)
    }
  }
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex flex-wrap items-center gap-2 border-b border-line tone-panel-80 p-2 text-xs">
      <strong className="text-accent">{target.name}</strong>
      {brushes.map(tool => <Button key={tool.label} size="sm" disabled={busy || !!preview}
        variant={tool === brush ? 'primary' : 'secondary'} onClick={() => setBrush(tool)}>{tool.label}</Button>)}
      <Button size="sm" disabled={!canUndo} onClick={() => setIndex(index - 1)}>Undo</Button>
      <Button size="sm" disabled={!canRedo} onClick={() => setIndex(index + 1)}>Redo</Button>
      <Toggle label="Unclaimed land" checked={highlight} onChange={setHighlight} />
      <span>{covered}/{land.length} land cells claimed</span>
      <span className="text-dim">{hover ? (owner ? (owner === active ? target.name : placeName(regions, owner)) : 'Unclaimed') : 'Middle drag to pan'}</span>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
      <Button size="sm" disabled={busy || !!preview} onClick={() => void apply()}>Apply</Button>
    </div>
    <LiveMapCanvas map={map} held={held} live={live} place={place} spawners={[]} suspendHits className="min-h-0 flex-1" overlay={
      <svg {...boxSvg(area)} className="absolute z-30 overflow-hidden touch-none cursor-crosshair text-warn"
        onContextMenu={e => { e.preventDefault(); cancelStroke() }}
        onPointerDown={e => {
          if (e.button !== 0 || busy || stroke.current) return
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          stroke.current = { pointer: e.pointerId, last: point(e), next: { ...base }, changed: false }
          sample(e)
        }}
        onPointerMove={sample} onPointerLeave={() => setHover(null)}
        onPointerUp={e => {
          const drag = stroke.current
          if (!drag || drag.pointer !== e.pointerId) return
          sample(e)
          if (drag.changed) {
            setHistory([...history.slice(0, index + 1), drag.next])
            setIndex(index + 1)
          }
          cancelStroke()
        }}
        onPointerCancel={cancelStroke} onLostPointerCapture={cancelStroke}>
        <defs><pattern id={pattern} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 10L10 0" className="stroke-secondary-ink" strokeWidth={3} />
        </pattern></defs>
        {shapes}
        {hover && <path d={outline(hover)} className="stroke-warn fill-warn/20" strokeWidth={3} vectorEffect="non-scaling-stroke" fillRule="evenodd" />}
      </svg>
    } />
  </div>
}
