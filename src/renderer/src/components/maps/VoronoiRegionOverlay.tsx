import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { cellAt, cellIntervals, type MapCell } from '@shared/game/geography'
import { mapArea, type MapData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import { useEscapeLayer } from '../../lib/escape'
import { failed } from '../../lib/notify'
import { Button, Toggle } from '../ui'
import { MapCanvas } from './MapCanvas'
import { placeName } from './placeShapes'

type Owners = Record<string, string>
interface Territory {
  map: MapData
  owners: Owners
  regions?: Record<string, WorldEntity>
  selectedRegion: string | null
  showFills?: boolean
}

const REGION_TINTS = [
  'var(--color-tint-cyan)',
  'var(--color-tint-amber)',
  'var(--color-tint-purple)',
  'var(--color-tint-green)',
  'var(--color-tint-sky)',
  'var(--color-tint-red)',
  'var(--color-tint-yellow)',
  'var(--color-accent)'
]

function regionTint(key: string): string {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return REGION_TINTS[(h >>> 0) % REGION_TINTS.length]
}

function outline(cell: MapCell) {
  return [cell.outline, ...cell.holes].map(ring => 'M' + ring.map(p => p.x + ',' + p.y).join('L') + 'Z').join('')
}

// Split at coastline junctions before comparing neighbours. A long edge can
// meet multiple independently owned fragments on the opposite shore.
function borders(map: MapData, owners: Owners, selected: string | null) {
  const normal: string[] = []
  const active: string[] = []
  for (const cell of map.subdivision?.cells ?? []) {
    const owner = owners[cell.id]
    if (!owner) continue
    for (const ring of [cell.outline, ...cell.holes]) {
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]
        const cuts = cellIntervals(map, p, q)
        for (let j = 1; j < cuts.length; j++) {
          const a = cuts[j - 1], b = cuts[j]
          const dx = b.x - a.x, dy = b.y - a.y
          const length = Math.hypot(dx, dy)
          if (!length) continue
          // Rings have their filled side on the right in screen coordinates.
          const delta = Math.min(length / 4, Math.sqrt(Number.EPSILON) * Math.max(1, map.subdivision!.parameters.spacing))
          const across = cellAt(map, { x: (a.x + b.x) / 2 + dy * delta / length, y: (a.y + b.y) / 2 - dx * delta / length })
          const neighbour = across && owners[across.id]
          if (neighbour === owner || (neighbour && neighbour < owner)) continue
          const lines = selected && (selected === owner || selected === neighbour) ? active : normal
          lines.push('M' + a.x + ',' + a.y + 'L' + b.x + ',' + b.y)
        }
      })
    }
  }
  return [normal.join(''), active.join('')]
}

export function VoronoiRegionOverlay({ map, owners, regions, selectedRegion, showFills = true }: Territory) {
  const [normal, active] = useMemo(() => borders(map, owners, selectedRegion), [map.subdivision, owners, selectedRegion])
  const area = mapArea(map)

  const regionShapes = useMemo(() => {
    const byOwner = new Map<string, { paths: string[]; sumX: number; sumY: number; count: number; anchor: Point }>()
    for (const cell of map.subdivision?.cells ?? []) {
      const owner = owners[cell.id]
      if (!owner) continue
      let entry = byOwner.get(owner)
      if (!entry) {
        entry = { paths: [], sumX: 0, sumY: 0, count: 0, anchor: cell.site }
        byOwner.set(owner, entry)
      }
      entry.paths.push(outline(cell))
      entry.sumX += cell.site.x
      entry.sumY += cell.site.y
      entry.count += 1
    }
    return [...byOwner.entries()].map(([key, data]) => {
      const cx = data.sumX / Math.max(1, data.count)
      const cy = data.sumY / Math.max(1, data.count)
      return {
        key,
        name: regions ? placeName(regions, key) : key,
        tone: regionTint(key),
        d: data.paths.join(''),
        center: { x: cx, y: cy }
      }
    })
  }, [map.subdivision, owners, regions])

  return (
    <svg width={area.w} height={area.h} className="pointer-events-none absolute inset-0 z-[1]" fill="none">
      {showFills &&
        regionShapes.map((r) => {
          const isSelected = r.key === selectedRegion
          return (
            <path
              key={r.key}
              d={r.d}
              fillRule="evenodd"
              style={{ fill: r.tone }}
              fillOpacity={isSelected ? 0.28 : 0.16}
            />
          )
        })}
      {/* Dark halo behind borders for crisp contrast over both light sand and dark ocean */}
      <path d={normal} className="stroke-bg/80" strokeWidth={4.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={normal} className="stroke-ink/90" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {active && (
        <>
          <path d={active} className="stroke-bg/90" strokeWidth={6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={active} className="stroke-accent" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
      {regionShapes.map((r) => {
        const isSelected = r.key === selectedRegion
        return (
          <g key={`lbl-${r.key}`} transform={`translate(${r.center.x}, ${r.center.y})`}>
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className="font-display font-bold stroke-bg fill-bg"
              strokeWidth={4}
              strokeLinejoin="round"
              style={{ fontSize: isSelected ? 15 : 13, paintOrder: 'stroke' }}
            >
              {r.name}
            </text>
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className={isSelected ? 'font-display font-bold fill-accent' : 'font-display font-bold fill-ink'}
              style={{ fontSize: isSelected ? 15 : 13 }}
            >
              {r.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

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
  map: MapData
  owners: Owners
  regions: Record<string, WorldEntity>
  target: PaintTarget
  place: string
  enabled: (key: string) => boolean
  onCancel: () => void
  onApply: (owners: Owners) => Promise<void>
}

export function TerritoryPainter({ map, owners, regions, target, place, enabled, onCancel, onApply }: Props) {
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
  const area = mapArea(map)
  const cells = map.subdivision!.cells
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
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      const redo = key === 'y' || (key === 'z' && e.shiftKey)
      if (key !== 'z' && !redo) return
      e.preventDefault()
      if (redo ? canRedo : canUndo) setIndex(i => i + (redo ? 1 : -1))
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [canUndo, canRedo])

  function point(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - rect.left) * area.w / rect.width, y: (e.clientY - rect.top) * area.h / rect.height }
  }
  function sample(e: PointerEvent<SVGSVGElement>) {
    const at = point(e)
    setHover(cellAt(map, at))
    const drag = stroke.current
    if (!drag || drag.pointer !== e.pointerId) return
    let changed = false
    const touch = (p: Point) => {
      const cell = cellAt(map, p)
      if (!cell) return
      const old = drag.next[cell.id]
      if ((old && !enabled(old)) || !brush.accepts(old, active)) return
      brush.assign(drag.next, cell.id, active)
      changed = drag.changed = true
    }
    const cuts = cellIntervals(map, drag.last, at)
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i]
      touch({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    }
    touch(at)
    drag.last = at
    if (changed) setPreview({ ...drag.next })
  }
  const paths = useMemo(() => cells.map(cell => ({ cell, d: outline(cell) })), [cells])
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
    <MapCanvas map={map} place={place} spawners={[]} suspendHits className="min-h-0 flex-1" overlay={
      <svg width={area.w} height={area.h} className="absolute inset-0 z-30 touch-none cursor-crosshair text-warn"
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
