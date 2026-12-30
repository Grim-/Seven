import { useEffect, useRef, type ReactNode } from 'react'
import { brushShapeOf } from '@shared/extensions/brushes'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { areaHolds, areaShared } from '@shared/mapLayers/area'
import { cornersArea, lineBrushTiles } from '../../wangAutoTile'
import { useStrokeSession } from '../useStrokeSession'
import { useToolSurface, type SurfaceSpot, type ToolSurfaceHost } from '../ToolSurface'
import type { MapBrush } from '../brushes/MapBrush'
import { useBrushControls } from '../brushes/useBrushControls'
import type { PaintMode, PaintSpot, PaintTile } from '../paintModes/PaintMode'
import type { PaintBrushOptions, PaintTarget } from '../paintModes/PaintTarget'

/** What a painting layer needs of its tool's context: the surface, starting an undo step, and rolling back an aborted stroke. */
export interface PaintHost extends ToolSurfaceHost {
  pushUndo(): void
  abortStroke(): void
}

interface Props<Ctx extends PaintHost, Opts extends PaintBrushOptions> {
  props: ToolProps<Ctx, Opts>
  brush: MapBrush<Ctx, Opts>
  /** What it paints onto; null when there is nothing to paint (no layer). */
  target: PaintTarget | null
  mode: PaintMode
  /** The tool erases (Erase), rather than only Shift-drags. */
  erase: boolean
  /** Changes that drop a stroke under way and clear the preview (the layer painted, the stamp held…). */
  resetOn: readonly unknown[]
  /** Brush settings and what it holds, whose change redraws the preview under a still pointer. */
  redrawOn: readonly unknown[]
  /** Drawn on the map under the brush (the Collision tool's tint of patches), in map pixels. */
  under?: ReactNode
}

const SQUARE = { borderRadius: '0px', clipPath: 'none' }
/** Above this tile count, rect/span/lasso drags skip per-tile Wang ghosting so 5k–50k tile selections stay instant. */
const MAX_LIVE_GHOST_TILES = 400

/**
 * A painting tool on the canvas, for any `PaintTarget`: its paint mode (a click, a live or deferred drag, or a freehand
 * closed loop), with a live preview of what it will leave. Shift-drag erases, Ctrl+Shift-drag erases only what the brush
 * holds, Alt+click picks what a tile holds.
 */
export function PaintLayer<Ctx extends PaintHost, Opts extends PaintBrushOptions>({ props, brush, target, mode, erase, resetOn, redrawOn, under }: Props<Ctx, Opts>): ReactNode {
  const { ctx, opts } = props
  const controls = useBrushControls(brush, props)
  const surface = useToolSurface(ctx)
  const { tileW, tileH, preview, cursor } = surface
  const session = useStrokeSession()
  const lassoPolyRef = useRef<SVGPolygonElement>(null)

  const gesture = useRef({
    active: false,
    startCol: 0,
    startRow: 0,
    lastCol: 0,
    lastRow: 0,
    seed: (Math.random() * 0x7fffffff) | 0,
    /** The ghost under the pointer is showing for (lastCol, lastRow). */
    hovering: false,
    touched: new Set<number>(),
    pending: [] as number[],
    trail: [] as PaintTile[],
    filter: null as ((tile: number) => boolean) | null,
    /** This stroke erases (the Erase tool, or Shift held). */
    erase: false,
    /** Ctrl+Shift: erases only tiles holding what the brush holds. */
    onlyHeld: false
  })
  const latest = useRef(target)
  latest.current = target
  const latestCtx = useRef(ctx)
  latestCtx.current = ctx

  const clearLasso = () => {
    if (lassoPolyRef.current) lassoPolyRef.current.setAttribute('points', '')
  }

  const drawLassoTrail = (trail: readonly PaintTile[]) => {
    const poly = lassoPolyRef.current
    if (!poly) return
    if (trail.length < 2) {
      poly.setAttribute('points', '')
      return
    }
    poly.setAttribute(
      'points',
      trail.map((p) => `${(p.col + 0.5) * tileW},${(p.row + 0.5) * tileH}`).join(' ')
    )
  }

  /** The stroke under way erases (Shift, or the Erase tool); outside a stroke, the tool does. */
  const erasingNow = () => (gesture.current.active ? gesture.current.erase : erase)

  const takePendingBatch = () => {
    const g = gesture.current
    if (g.pending.length === 0 || !latest.current) return undefined
    const batch = g.pending
    const batchErase = g.erase
    const batchSeed = g.seed
    g.pending = []
    return () => latest.current?.paint(batch, batchErase, true, batchSeed)
  }

  const scheduleFlush = () => {
    session.schedule(() => takePendingBatch()?.())
  }

  useEffect(() => {
    const g = gesture.current
    const wasLive = g.active && mode.live
    void session.abort(wasLive ? () => latestCtx.current.abortStroke() : undefined)
    g.active = false
    g.touched.clear()
    g.hovering = false
    g.pending = []
    g.trail = []
    g.filter = null
    clearLasso()
    preview.clear()
  }, [mode, erase, ...resetOn])

  const inside = (col: number, row: number) => target !== null && areaHolds(target.area, col, row)

  /** Where the mode works now; null without a target. */
  const spotOf = (): PaintSpot | null =>
    target
      ? {
          target,
          brush: opts,
          footprint: (c0, r0, c1, r1) =>
            lineBrushTiles(c0, r0, c1, r1, opts.size, target.area, { shape: opts.shape, falloff: opts.falloff, density: opts.density, seed: gesture.current.seed })
        }
      : null

  /** Whether a candidate tile passes the current stroke's origin filter and Ctrl+Shift `onlyHeld` constraint. */
  const keepsTile = (spot: PaintSpot, tile: number): boolean => {
    const g = gesture.current
    if (g.filter && !g.filter(tile)) return false
    if (g.onlyHeld && !spot.target.holds(tile)) return false
    return true
  }

  /** The preview of painting `painted`: each tile it would change drawn as it would end up. Returns how many change. */
  const ghost = (painted: number[]): number => {
    preview.clear()
    const draw = preview.context()
    if (!draw || !target || painted.length === 0 || (!erasingNow() && !mode.holding(target))) return 0
    const tiles = target.ghost(painted, erasingNow(), gesture.current.seed)
    if (!tiles.length) return 0
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity
    for (const { column: c, row: r } of tiles) {
      minC = Math.min(minC, c)
      maxC = Math.max(maxC, c)
      minR = Math.min(minR, r)
      maxR = Math.max(maxR, r)
    }
    preview.around(((minC + maxC + 1) / 2) * tileW, ((minR + maxR + 1) / 2) * tileH)
    preview.clear()
    for (const t of tiles) {
      const px = t.column * tileW - preview.origin.current.x
      const py = t.row * tileH - preview.origin.current.y
      if (px + tileW < 0 || py + tileH < 0 || px >= preview.width || py >= preview.height) continue
      draw.clearRect(px, py, tileW, tileH)
      t.draw(draw, px, py, tileW, tileH)
    }
    return tiles.length
  }

  /** The preview of a freehand dragged loop. */
  const freehandPreview = (spot: PaintSpot, trail: readonly PaintTile[], to: PaintTile) => {
    drawLassoTrail(trail)
    cursor.hide()
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity
    for (const p of trail) {
      if (p.col < minC) minC = p.col
      if (p.col > maxC) maxC = p.col
      if (p.row < minR) minR = p.row
      if (p.row > maxR) maxR = p.row
    }
    const approxArea = (maxC - minC + 1) * (maxR - minR + 1)
    if (approxArea <= MAX_LIVE_GHOST_TILES * 2) {
      const tiles = mode.trailSpan(spot, trail).filter((t) => keepsTile(spot, t))
      if (tiles.length <= MAX_LIVE_GHOST_TILES) ghost(tiles)
      else preview.clear()
      cursor.badge(mode.trailBadge(trail, tiles.length), to.col * tileW, to.row * tileH)
    } else {
      preview.clear()
      cursor.badge(mode.trailBadge(trail, approxArea), to.col * tileW, to.row * tileH)
    }
  }

  /** The preview of a dragged span from its start to a tile, outlined at crisp screen thickness when the mode outlines. */
  const spanPreview = (spot: PaintSpot, start: PaintTile, to: PaintTile) => {
    const span = mode.outlines ? areaShared(cornersArea(start.col, start.row, to.col, to.row), spot.target.area) : null
    if (span) {
      const boundsCount = span.columns * span.rows
      let shownCount = boundsCount
      if (boundsCount <= MAX_LIVE_GHOST_TILES) {
        const tiles = mode.span(spot, start, to).filter((t) => keepsTile(spot, t))
        shownCount = tiles.length
        ghost(tiles)
      } else {
        preview.clear()
      }
      const borderPx = Math.max(2, Math.round(2 / Math.max(0.05, ctx.zoom)))
      const left = span.column * tileW
      const top = span.row * tileH
      cursor.box(left, top, span.columns * tileW, span.rows * tileH, {
        ...SQUARE,
        borderWidth: `${borderPx}px`
      })
      cursor.badge(mode.spanBadge(start, to, shownCount), left, top)
      return
    }
    const tiles = mode.span(spot, start, to).filter((t) => keepsTile(spot, t))
    ghost(tiles)
  }

  /** What one click here would paint, before clicking. */
  const hoverTiles = (col: number, row: number): number[] => {
    const spot = spotOf()
    return spot && inside(col, row) ? mode.hover(spot, { col, row }) : []
  }

  /** The brush outline at a tile; `resize` shows the brush at that size whatever the mode (while resizing it). */
  const showCursor = (col: number, row: number, text?: string, resize?: number) => {
    if (!target || (resize === undefined && mode.hidesCursor(target))) {
      cursor.hide()
      cursor.badge(text, col * tileW, row * tileH)
      return
    }
    const size = resize ?? mode.cursorSize(opts)
    const offset = Math.floor(size / 2)
    const left = (col - offset) * tileW
    const top = (row - offset) * tileH
    cursor.box(left, top, size * tileW, size * tileH, size > 1 ? brushShapeOf(opts.shape)?.cursorStyle(size * tileW) ?? SQUARE : SQUARE)
    cursor.badge(text, left, top)
  }

  const cursorClass = erase ? 'border-alert bg-alert/18' : (mode.cursorClass ?? 'border-accent bg-accent/15')
  const strokeWidthPx = Math.max(2, Math.round(2 / Math.max(0.05, ctx.zoom)))

  // The preview and outline under the pointer follow the brush when it changes without the pointer moving.
  useEffect(() => {
    const g = gesture.current
    if (g.active || !g.hovering) return
    ghost(hoverTiles(g.lastCol, g.lastRow))
    showCursor(g.lastCol, g.lastRow, controls.adjusting()?.readout(opts))
  }, [opts.size, opts.shape, opts.falloff, opts.density, target, ...redrawOn])

  const clampTile = (area: PaintTarget['area'], col: number, row: number): PaintTile => ({
    col: Math.max(area.column, Math.min(area.column + area.columns - 1, col)),
    row: Math.max(area.row, Math.min(area.row + area.rows - 1, row))
  })

  const painting = surface.render(
    {
      wheel: (e) => controls.wheel(e),
      dropGesture: () =>
        controls.dropGesture(() => {
          const g = gesture.current
          if (!g.active) return false
          const wasLive = mode.live
          g.active = false
          g.touched.clear()
          g.pending = []
          g.trail = []
          g.filter = null
          clearLasso()
          cursor.badge(undefined, 0, 0)
          void session.abort(wasLive ? () => latestCtx.current.abortStroke() : undefined)
          return true
        }),
      down: (e, { col, row, point }) => {
        if (controls.down(e)) return
        const spot = spotOf()
        if (!spot || !inside(col, row)) return
        const at = { col, row }
        if (e.altKey) {
          spot.target.pick(col, row)
          return
        }
        const erasing = erase || e.shiftKey
        // A mode holding nothing paints nothing; what it paints with is picked in the tool's palette.
        if (!erasing && !mode.holding(spot.target)) return
        if (mode.click) {
          mode.click(spot, at, erasing)
          gesture.current.hovering = false
          preview.clear()
          return
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        const g = gesture.current
        session.begin()
        g.active = true
        g.erase = erasing
        g.onlyHeld = e.shiftKey && (e.ctrlKey || e.metaKey)
        g.filter = mode.strokeFilter(spot.target, at)
        g.startCol = g.lastCol = col
        g.startRow = g.lastRow = row
        g.hovering = false
        g.touched.clear()
        g.pending = []
        g.trail = mode.freehand ? [at] : []
        clearLasso()
        preview.around(point.x, point.y)
        preview.clear()
        if (mode.live) {
          ctx.pushUndo()
          for (const tile of mode.span(spot, at, at)) {
            if (!keepsTile(spot, tile)) continue
            g.touched.add(tile)
            g.pending.push(tile)
          }
          scheduleFlush()
          showCursor(col, row, mode.spanBadge(at, at, g.touched.size))
        } else if (mode.freehand) {
          freehandPreview(spot, g.trail, at)
        } else {
          spanPreview(spot, at, at)
          if (!mode.outlines) showCursor(col, row, mode.spanBadge(at, at, g.touched.size))
        }
      },
      move: (e, { col, row }, coalesced: readonly SurfaceSpot[]) => {
        if (controls.move(e)) return
        const g = gesture.current
        if (!g.active) {
          if (col !== g.lastCol || row !== g.lastRow || !g.hovering) {
            g.lastCol = col
            g.lastRow = row
            g.hovering = true
            showCursor(col, row, target ? mode.hoverBadge(target, ghost(hoverTiles(col, row))) : undefined)
          }
          return
        }
        const spot = spotOf()
        if (!spot) return
        const { area } = spot.target
        const start = { col: g.startCol, row: g.startRow }
        if (mode.live) {
          let moved = false
          for (const sample of coalesced) {
            const to = clampTile(area, sample.col, sample.row)
            if (to.col === g.lastCol && to.row === g.lastRow) continue
            moved = true
            for (const tile of mode.span(spot, { col: g.lastCol, row: g.lastRow }, to)) {
              if (!g.touched.has(tile) && keepsTile(spot, tile)) {
                g.touched.add(tile)
                g.pending.push(tile)
              }
            }
            g.lastCol = to.col
            g.lastRow = to.row
          }
          if (!moved) return
          if (g.pending.length > 0) scheduleFlush()
          showCursor(g.lastCol, g.lastRow, mode.spanBadge(start, { col: g.lastCol, row: g.lastRow }, g.touched.size))
        } else if (mode.freehand) {
          let moved = false
          for (const sample of coalesced) {
            const to = clampTile(area, sample.col, sample.row)
            if (to.col === g.lastCol && to.row === g.lastRow) continue
            moved = true
            g.trail.push(to)
            g.lastCol = to.col
            g.lastRow = to.row
          }
          if (!moved) return
          freehandPreview(spot, g.trail, { col: g.lastCol, row: g.lastRow })
        } else {
          if (col === g.lastCol && row === g.lastRow) return
          const to = clampTile(area, col, row)
          spanPreview(spot, start, to)
          if (!mode.outlines) showCursor(to.col, to.row, mode.spanBadge(start, to, g.touched.size))
          g.lastCol = to.col
          g.lastRow = to.row
        }
      },
      up: () => {
        if (controls.up()) {
          cursor.badge(undefined, 0, 0)
          return
        }
        const g = gesture.current
        if (!g.active) return
        g.active = false
        cursor.badge(undefined, 0, 0)
        clearLasso()
        const spot = spotOf()
        const strokeSeed = g.seed
        if (spot) {
          if (mode.live) {
            const allTouched = [...g.touched]
            const finalBatch = takePendingBatch()
            void session.finish(finalBatch, () => spot.target.settle?.(allTouched))
          } else {
            const raw = mode.freehand
              ? mode.trailSpan(spot, g.trail)
              : mode.span(spot, { col: g.startCol, row: g.startRow }, { col: g.lastCol, row: g.lastRow })
            const kept = raw.filter((tile) => keepsTile(spot, tile))
            void session.finish()
            if (kept.length > 0) void spot.target.paint(kept, g.erase, false, strokeSeed)
          }
        } else {
          void session.finish()
        }
        g.touched.clear()
        g.trail = []
        g.filter = null
        g.seed = (Math.random() * 0x7fffffff) | 0
        g.hovering = false
        preview.clear()
      },
      leave: () => {
        if (gesture.current.active) return
        cursor.hide()
        cursor.badge(undefined, 0, 0)
        gesture.current.hovering = false
        preview.clear()
      }
    },
    cursorClass,
    mode.freehand ? (
      <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
        <polygon
          ref={lassoPolyRef}
          points=""
          strokeWidth={strokeWidthPx}
          strokeDasharray={`${strokeWidthPx * 3} ${strokeWidthPx * 2}`}
          className={erase ? 'fill-alert/14 stroke-alert' : 'fill-accent/14 stroke-accent'}
        />
      </svg>
    ) : undefined
  )
  return (
    <>
      {under}
      {painting}
      {controls.palette}
    </>
  )
}
