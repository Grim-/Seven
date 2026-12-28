import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Point } from '@shared/shapes'
import { mapBounds, type MapSpace } from '@shared/maps'
import type { WorldEntity } from '@shared/world'
import { cn } from '../../../lib/cn'
import { boxSvg, spotOver } from '../../space/boxFrame'
import { placeName } from '../placeShapes'
import { MapCells } from '@shared/game/cells/MapCells'
import { ownerBorders, splitBorders } from '@shared/game/cellBorders'
import { useCellsInView } from './useCellsInView'
import { cellPath, regionTint, segmentsPath, type CellLook, type CellOwners } from './cellPaths'
import { useLiveMap } from '../HeldLayers'

interface LookSpec {
  fill: number
  fillPicked: number
  cellEdges: boolean
  borders: 'strong' | 'thin' | 'soft'
  labels: 'full' | 'faint' | 'none'
}

const LOOKS: Record<CellLook, LookSpec> = {
  cells: { fill: 0.1, fillPicked: 0.22, cellEdges: true, borders: 'strong', labels: 'faint' },
  clear: { fill: 0.16, fillPicked: 0.28, cellEdges: false, borders: 'strong', labels: 'full' },
  subtle: { fill: 0.05, fillPicked: 0.14, cellEdges: false, borders: 'thin', labels: 'faint' },
  soft: { fill: 0, fillPicked: 0, cellEdges: false, borders: 'soft', labels: 'none' }
}

interface Props {
  map: MapSpace
  look: CellLook
  /** Who owns each cell (a world's regions); none draws cells alone. */
  owners?: CellOwners
  regions?: Record<string, WorldEntity>
  selectedRegion?: string | null
  /** Where a selected thing sits; its region is drawn as clearly as the selected one. */
  thingAt?: Point | null
  /** Lights the region under the pointer. */
  followPointer?: boolean
}

const NO_OWNERS: CellOwners = {}

/** The one drawing of a map's cells and regions, for every editor and view; the look says how loud it is. */
export function MapCellsDrawing({ map: given, look, owners = NO_OWNERS, regions, selectedRegion = null, thingAt = null, followPointer = false }: Props) {
  const map = useLiveMap(given)
  const spec = LOOKS[look]
  const blur = useId()
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoverRegion, setHoverRegion] = useState<string | null>(null)
  const area = mapBounds(map)
  const reader = MapCells.of(map)
  const cells = useCellsInView(map)
  const thingRegion = thingAt ? reader.dataAt(owners, thingAt) : null

  useEffect(() => {
    const svg = svgRef.current
    const layer = svg?.parentElement
    if (!followPointer || !svg || !layer) return
    const move = (e: globalThis.PointerEvent) => {
      setHoverRegion(reader.dataAt(owners, spotOver(svg, area, e)))
    }
    const leave = () => setHoverRegion(null)
    layer.addEventListener('pointermove', move)
    layer.addEventListener('pointerleave', leave)
    return () => {
      layer.removeEventListener('pointermove', move)
      layer.removeEventListener('pointerleave', leave)
      setHoverRegion(null)
    }
  }, [followPointer, reader, owners, area.x, area.y, area.w, area.h])

  const highlighted = useMemo(
    () => [...new Set([selectedRegion, thingRegion, hoverRegion].filter((k): k is string => Boolean(k)))],
    [selectedRegion, thingRegion, hoverRegion]
  )
  const borders = useMemo(() => ownerBorders(reader, owners, cells), [reader, owners, cells])
  const { normal, active } = useMemo(() => {
    const split = splitBorders(borders, highlighted)
    return { normal: segmentsPath(split.normal), active: segmentsPath(split.active) }
  }, [borders, highlighted])
  const edges = useMemo(() => (spec.cellEdges ? cells.map(cellPath).join('') : ''), [cells, spec.cellEdges])

  const shapes = useMemo(() => {
    const byOwner = new Map<string, { paths: string[]; sum: Point; count: number }>()
    for (const cell of cells) {
      const owner = owners[cell.id]
      if (!owner) continue
      const entry = byOwner.get(owner) ?? { paths: [], sum: { x: 0, y: 0 }, count: 0 }
      entry.paths.push(cellPath(cell))
      entry.sum = { x: entry.sum.x + cell.site.x, y: entry.sum.y + cell.site.y }
      entry.count += 1
      byOwner.set(owner, entry)
    }
    return [...byOwner.entries()].map(([key, data]) => ({
      key,
      name: regions ? placeName(regions, key) : key,
      tone: regionTint(key),
      d: data.paths.join(''),
      center: { x: data.sum.x / data.count, y: data.sum.y / data.count }
    }))
  }, [cells, owners, regions])

  return (
    // Cells are made for whole chunks: what lies past the map's edge is cut off by the svg.
    <svg ref={svgRef} {...boxSvg(area)} className="pointer-events-none absolute z-[1] overflow-hidden" fill="none">
      {spec.borders === 'soft' && (
        <defs>
          <filter id={blur} x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation={3} />
          </filter>
        </defs>
      )}
      {spec.fill > 0 &&
        shapes.map((r) => (
          <path
            key={r.key}
            d={r.d}
            fillRule="evenodd"
            style={{ fill: r.tone }}
            fillOpacity={highlighted.includes(r.key) ? spec.fillPicked : spec.fill}
          />
        ))}
      {edges && <path d={edges} className="stroke-ink/25" strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {spec.borders === 'strong' && (
        <>
          <path d={normal} className="stroke-bg/80" strokeWidth={4.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={normal} className="stroke-ink/90" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
      {spec.borders === 'thin' && <path d={normal} className="stroke-ink/45" strokeWidth={1.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {spec.borders === 'soft' && <path d={normal + active} className="stroke-ink/30" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" filter={`url(#${blur})`} />}
      {active && spec.borders !== 'soft' && (
        <>
          <path d={active} className="stroke-bg/90" strokeWidth={6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={active} className="stroke-accent" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
      {spec.labels !== 'none' &&
        shapes.map((r) => {
          const lit = highlighted.includes(r.key)
          const size = lit ? 'text-[15px]' : 'text-[13px]'
          return (
            <g key={`label-${r.key}`} transform={`translate(${r.center.x}, ${r.center.y})`} opacity={spec.labels === 'faint' && !lit ? 0.55 : 1}>
              <text textAnchor="middle" dominantBaseline="central" className={cn('font-display font-bold stroke-bg fill-bg [paint-order:stroke]', size)} strokeWidth={4} strokeLinejoin="round">
                {r.name}
              </text>
              <text textAnchor="middle" dominantBaseline="central" className={cn('font-display font-bold', lit ? 'fill-accent' : 'fill-ink', size)}>
                {r.name}
              </text>
            </g>
          )
        })}
    </svg>
  )
}
