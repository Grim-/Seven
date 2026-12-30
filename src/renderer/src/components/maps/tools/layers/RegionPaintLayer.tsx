import { useRef } from 'react'
import type { MapCell } from '@shared/game/geography'
import { MapCells } from '@shared/game/cells/MapCells'
import type { Point } from '@shared/shapes'
import { placeName } from '@shared/world'
import { failed } from '../../../../lib/notify'
import { toast } from '../../../../store/toasts'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { boxSvg } from '../../../space/boxFrame'
import { cellPath, regionTint } from '../../cells/cellPaths'
import type { AtlasToolContext, PendingRegion } from '../AtlasTool'
import { stepPointsAlong } from '../StrokeSession'
import { useStrokeSession } from '../useStrokeSession'
import { useToolSurface, type SurfaceSpot } from '../ToolSurface'
import { REGION_BRUSH, type RegionBrushOptions, type RegionPaintMode } from '../brushes/RegionBrush'
import { useBrushControls } from '../brushes/useBrushControls'

const ROUND = { borderRadius: '9999px', clipPath: 'none' }

interface ActiveRegionStroke {
  pointerId: number
  erasing: boolean
  mode: RegionPaintMode
  activeRegion: string | null
  pending: PendingRegion | null
  last: Point
  baseOwners: Record<string, string>
  nextOwners: Record<string, string>
  claimedPaths: Map<string, string>
  erasedPaths: Map<string, string>
}

/** True when `cell` overlaps the circle `(center, r)` (checks center inclusion, site distance, and outline vertices). */
function cellTouchesCircle(cell: MapCell, center: Point, r: number): boolean {
  if (Math.hypot(cell.site.x - center.x, cell.site.y - center.y) <= r) return true
  for (const v of cell.outline) {
    if (Math.hypot(v.x - center.x, v.y - center.y) <= r) return true
  }
  return false
}

/** Collects every loaded cell touched along segment `a → b` for brush diameter `sizeTiles`. */
function cellsTouchedAlong(reader: MapCells, a: Point, b: Point, sizeTiles: number, tileW: number): MapCell[] {
  const seen = new Map<string, MapCell>()
  const add = (cell: MapCell | null) => {
    if (cell && !seen.has(cell.id)) seen.set(cell.id, cell)
  }

  // Always include exact cell crossings along the centerline so thin cells never slip past fast drags.
  const cuts = reader.crossings(a, b)
  for (let i = 1; i < cuts.length; i++) {
    const p = cuts[i - 1]!
    const q = cuts[i]!
    add(reader.at({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }))
  }
  add(reader.at(b))

  if (sizeTiles > 1) {
    const r = (sizeTiles * tileW) / 2
    const stepPx = Math.max(8, r * 0.45)
    for (const c of [a, ...stepPointsAlong(a, b, stepPx)]) {
      add(reader.at(c))
      for (const candidate of reader.inArea({ x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 })) {
        if (cellTouchesCircle(candidate, c, r)) add(candidate)
      }
    }
  }
  return [...seen.values()]
}

/** Whether `mode` (or `erasing`) may alter a cell currently owned by `oldOwner`. */
function canEditCell(
  ctx: AtlasToolContext,
  oldOwner: string | undefined,
  activeRegion: string | null,
  mode: RegionPaintMode,
  erasing: boolean
): boolean {
  if (oldOwner && !ctx.regionEnabled(oldOwner)) return false
  if (erasing) return Boolean(oldOwner && (!activeRegion || oldOwner === activeRegion))
  if (!activeRegion) return false
  if (oldOwner === activeRegion) return false
  if (mode === 'claim') return !oldOwner
  return true
}

/**
 * Live-canvas region painter for World Studio:
 * - Paints Land and Sea Voronoi cells right on the live Atlas canvas (`cellLook = 'cells'`) with zero screen swaps.
 * - Supports single-cell crossings (`size === 1`), multi-cell radius sweeps (`size > 1`), `Shift+Drag` erase,
 *   1-click same-domain (`'land'` or `'water'`) flood-fill across all map chunks, Right-Click mid-stroke cancel,
 *   and 1 undo step per stroke in `studio.history`.
 */
export function RegionPaintLayer(props: ToolProps<AtlasToolContext, RegionBrushOptions>) {
  const { ctx, opts } = props
  const surface = useToolSurface(ctx)
  const { cursor, tileW, captureArea } = surface
  const controls = useBrushControls(REGION_BRUSH, props)
  const strokeRef = useRef<ActiveRegionStroke | null>(null)
  const fillingRef = useRef(false)
  const claimedSvgRef = useRef<SVGPathElement>(null)
  const erasedSvgRef = useRef<SVGPathElement>(null)
  const hoverSvgRef = useRef<SVGPathElement>(null)
  const session = useStrokeSession()
  const latest = useRef(props)
  latest.current = props

  const clearSvgPaths = () => {
    claimedSvgRef.current?.setAttribute('d', '')
    erasedSvgRef.current?.setAttribute('d', '')
    hoverSvgRef.current?.setAttribute('d', '')
  }

  const flushStrokePaths = () => {
    const s = strokeRef.current
    if (!s) return
    claimedSvgRef.current?.setAttribute('d', [...s.claimedPaths.values()].join(''))
    erasedSvgRef.current?.setAttribute('d', [...s.erasedPaths.values()].join(''))
  }

  const radiusPx = () => (latest.current.opts.size * tileW) / 2

  const updateCursorAndHover = (at: Point, shiftHeld: boolean) => {
    const { ctx: now, opts: nowOpts } = latest.current
    const reader = MapCells.of(now.map)
    const adjust = controls.adjusting()
    const s = strokeRef.current

    if (nowOpts.mode !== 'fill' && nowOpts.size > 1) {
      const r = radiusPx()
      cursor.box(at.x - r, at.y - r, r * 2, r * 2, ROUND)
    } else {
      cursor.hide()
    }

    if (!s) {
      const hovered =
        nowOpts.mode === 'fill' || nowOpts.size <= 1
          ? (() => {
              const one = reader.at(at)
              return one ? [one] : []
            })()
          : cellsTouchedAlong(reader, at, at, nowOpts.size, tileW)
      hoverSvgRef.current?.setAttribute('d', hovered.map(cellPath).join(''))
      const under = reader.at(at)
      const ownerKey = under ? now.use.cellRegions?.[under.id] : undefined
      const ownerLabel = under
        ? ownerKey
          ? placeName(now.regions, ownerKey)
          : `Unclaimed ${under.domain === 'water' ? 'sea' : 'land'}`
        : undefined
      const badgeText = adjust ? adjust.readout(nowOpts) : shiftHeld ? 'Erase' : ownerLabel
      cursor.badge(badgeText, at.x, at.y - (nowOpts.size > 1 && nowOpts.mode !== 'fill' ? radiusPx() : 8))
    } else {
      hoverSvgRef.current?.setAttribute('d', '')
      const count = s.erasing ? s.erasedPaths.size : s.claimedPaths.size
      const text = adjust ? adjust.readout(nowOpts) : count > 0 ? `${s.erasing ? '-' : '+'}${count} cells` : undefined
      cursor.badge(text, at.x, at.y - (nowOpts.size > 1 ? radiusPx() : 8))
    }
  }

  const paintSegment = (s: ActiveRegionStroke, from: Point, to: Point): boolean => {
    const { ctx: now, opts: nowOpts } = latest.current
    const reader = MapCells.of(now.map)
    const touched = cellsTouchedAlong(reader, from, to, nowOpts.size, tileW)
    let changed = false
    for (const cell of touched) {
      const oldOwner = s.nextOwners[cell.id]
      if (!canEditCell(now, oldOwner, s.activeRegion, s.mode, s.erasing)) continue
      if (s.erasing) {
        delete s.nextOwners[cell.id]
        s.claimedPaths.delete(cell.id)
        if (s.baseOwners[cell.id]) s.erasedPaths.set(cell.id, cellPath(cell))
        changed = true
      } else if (s.activeRegion) {
        s.nextOwners[cell.id] = s.activeRegion
        s.erasedPaths.delete(cell.id)
        if (s.baseOwners[cell.id] !== s.activeRegion) s.claimedPaths.set(cell.id, cellPath(cell))
        changed = true
      }
    }
    return changed
  }

  const runFloodFill = async (at: Point, erasing: boolean) => {
    if (fillingRef.current) return
    const { ctx: now, opts: nowOpts, setOpts } = latest.current
    if (!now.canPaintRegions) {
      toast.info('Region layer locked', 'Show and unlock the Regions layer before editing.')
      return
    }
    const activeRegion = nowOpts.region
    const pending = nowOpts.pending && nowOpts.pending.key === activeRegion ? nowOpts.pending : null
    if (!erasing && !activeRegion) {
      toast.info('Pick a Region first', 'Choose an existing Region or click + New in the Regions slate.')
      return
    }
    if (!erasing && activeRegion && !pending && !now.regionEnabled(activeRegion)) {
      toast.info('Region unavailable', 'Show and unlock this Region’s group first.')
      return
    }

    fillingRef.current = true
    try {
      const { map: fullSpace, release } = await now.holdMap(null)
      let nextOwners: Record<string, string> | null = null
      try {
        const reader = MapCells.of(fullSpace)
        const start = reader.at(at)
        if (!start) return
        const baseOwners = now.use.cellRegions ?? {}
        const sourceOwner = baseOwners[start.id] ?? ''
        if (sourceOwner && !now.regionEnabled(sourceOwner)) {
          toast.info('Source Region locked', 'Unlock the Region currently owning this cell first.')
          return
        }
        if (erasing) {
          if (!sourceOwner || (activeRegion && sourceOwner !== activeRegion)) return
        } else if (sourceOwner === activeRegion) {
          return
        }

        const domain = start.domain
        const visited = new Set<string>([start.id])
        const queue: MapCell[] = [start]
        const drafted: Record<string, string> = { ...baseOwners }
        let count = 0

        while (queue.length > 0) {
          const cur = queue.shift()!
          if (erasing) {
            delete drafted[cur.id]
          } else if (activeRegion) {
            drafted[cur.id] = activeRegion
          }
          count++
          for (const nb of reader.neighbours(cur.id)) {
            if (visited.has(nb.id) || nb.domain !== domain) continue
            if ((baseOwners[nb.id] ?? '') !== sourceOwner) continue
            visited.add(nb.id)
            queue.push(nb)
          }
        }
        if (count > 0) nextOwners = drafted
      } finally {
        release()
      }

      if (nextOwners) {
        const regionLabel = pending?.name ?? (activeRegion ? placeName(now.regions, activeRegion) : 'Region')
        await now.applyRegionOwners(nextOwners, erasing ? `Clear ${regionLabel}` : `Fill ${regionLabel}`, erasing ? null : pending)
        if (pending && !erasing) setOpts({ pending: null, region: pending.key })
      }
    } catch (err) {
      failed('Could not fill region')(err)
    } finally {
      fillingRef.current = false
    }
  }

  const activeTone = opts.region ? regionTint(opts.region) : 'var(--color-accent)'

  return (
    <>
      {surface.render(
        {
          dropGesture: () =>
            controls.dropGesture(() => {
              if (!strokeRef.current) return false
              strokeRef.current = null
              void session.abort()
              clearSvgPaths()
              cursor.badge(undefined, 0, 0)
              return true
            }),
          wheel: (e) => controls.wheel(e),
          down: (e, { point }) => {
            if (controls.down(e)) return
            const { ctx: now, opts: nowOpts } = latest.current
            if (!now.canPaintRegions) {
              toast.info('Region layer locked', 'Show and unlock the Regions layer before editing.')
              return
            }
            const erasing = e.shiftKey || nowOpts.mode === 'erase'
            if (nowOpts.mode === 'fill' && !e.shiftKey) {
              void runFloodFill(point, false)
              return
            }
            const activeRegion = nowOpts.region
            const pending = nowOpts.pending && nowOpts.pending.key === activeRegion ? nowOpts.pending : null
            if (!erasing && !activeRegion) {
              toast.info('Pick a Region first', 'Choose an existing Region or click + New in the Regions slate.')
              return
            }
            if (!erasing && activeRegion && !pending && !now.regionEnabled(activeRegion)) {
              toast.info('Region unavailable', 'Show and unlock this Region’s group first.')
              return
            }

            e.currentTarget.setPointerCapture(e.pointerId)
            session.begin()
            const baseOwners = { ...(now.use.cellRegions ?? {}) }
            const s: ActiveRegionStroke = {
              pointerId: e.pointerId,
              erasing,
              mode: nowOpts.mode,
              activeRegion,
              pending: erasing ? null : pending,
              last: point,
              baseOwners,
              nextOwners: { ...baseOwners },
              claimedPaths: new Map(),
              erasedPaths: new Map()
            }
            strokeRef.current = s
            hoverSvgRef.current?.setAttribute('d', '')
            if (paintSegment(s, point, point)) flushStrokePaths()
            updateCursorAndHover(point, e.shiftKey)
          },
          move: (e, { point }, coalesced: readonly SurfaceSpot[]) => {
            if (!controls.move(e)) {
              const s = strokeRef.current
              if (s && s.pointerId === e.pointerId) {
                let changed = false
                for (const sample of coalesced) {
                  if (paintSegment(s, s.last, sample.point)) changed = true
                  s.last = sample.point
                }
                if (changed) session.schedule(flushStrokePaths)
              }
            }
            updateCursorAndHover(point, e.shiftKey)
          },
          up: (e, { point }) => {
            if (controls.up()) {
              updateCursorAndHover(point, e.shiftKey)
              return
            }
            const s = strokeRef.current
            if (!s || s.pointerId !== e.pointerId) return
            paintSegment(s, s.last, point)
            strokeRef.current = null
            void session.finish()
            clearSvgPaths()
            cursor.badge(undefined, 0, 0)

            const changedCount = s.claimedPaths.size + s.erasedPaths.size
            if (changedCount === 0) return
            const { ctx: now, setOpts } = latest.current
            const regionLabel = s.pending?.name ?? (s.activeRegion ? placeName(now.regions, s.activeRegion) : 'Region')
            const label = s.erasing ? `Erase ${regionLabel} territory` : `Paint ${regionLabel}`
            void now
              .applyRegionOwners(s.nextOwners, label, s.pending)
              .then(() => {
                if (s.pending) setOpts({ pending: null, region: s.pending.key })
              })
              .catch(failed('Could not save territory'))
          },
          leave: () => {
            cursor.hide()
            cursor.badge(undefined, 0, 0)
            if (!strokeRef.current) hoverSvgRef.current?.setAttribute('d', '')
          }
        },
        opts.mode === 'erase' ? 'border-alert bg-alert/12' : 'border-accent bg-accent/12',
        <svg {...boxSvg(captureArea)} className="pointer-events-none absolute overflow-visible" fill="none">
          <path
            ref={hoverSvgRef}
            fillRule="evenodd"
            vectorEffect="non-scaling-stroke"
            style={{ fill: opts.mode === 'erase' ? 'var(--color-alert)' : activeTone }}
            fillOpacity={0.18}
            className={opts.mode === 'erase' ? 'stroke-alert' : 'stroke-accent'}
            strokeWidth={1.75}
          />
          <path
            ref={claimedSvgRef}
            fillRule="evenodd"
            vectorEffect="non-scaling-stroke"
            style={{ fill: activeTone }}
            fillOpacity={0.4}
            className="stroke-accent"
            strokeWidth={2.25}
          />
          <path
            ref={erasedSvgRef}
            fillRule="evenodd"
            vectorEffect="non-scaling-stroke"
            className="fill-alert/25 stroke-alert"
            strokeDasharray="4 2"
            strokeWidth={2}
          />
        </svg>
      )}
      {controls.palette}
    </>
  )
}
