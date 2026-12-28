import { useEffect, useRef, type ReactNode } from 'react'
import { brushShapeOf } from '@shared/extensions/brushes'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { areaHolds, areaShared } from '@shared/mapLayers/area'
import { cornersArea, lineBrushTiles } from '../../wangAutoTile'
import { useToolSurface, type ToolSurfaceHost } from '../ToolSurface'
import type { MapBrush } from '../brushes/MapBrush'
import { useBrushControls } from '../brushes/useBrushControls'
import type { PaintMode, PaintSpot, PaintTile } from '../paintModes/PaintMode'
import type { PaintBrushOptions, PaintTarget } from '../paintModes/PaintTarget'

/** What a painting layer needs of its tool's context: the surface, and starting an undo step for a live stroke. */
export interface PaintHost extends ToolSurfaceHost {
  pushUndo(): void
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

/**
 * A painting tool on the canvas, for any `PaintTarget`: its paint mode (a click, or a drag painted as it goes or once let
 * go), with a live preview of exactly what it will leave. Shift-drag erases, Ctrl+Shift-drag erases only what the brush
 * holds, Alt+click picks what a tile holds.
 */
export function PaintLayer<Ctx extends PaintHost, Opts extends PaintBrushOptions>({ props, brush, target, mode, erase, resetOn, redrawOn, under }: Props<Ctx, Opts>): ReactNode {
  const { ctx, opts } = props
  const controls = useBrushControls(brush, props)
  const { colours } = useRoleColours()
  const surface = useToolSurface(ctx)
  const { tileW, tileH, preview, cursor } = surface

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
    rafId: null as number | null,
    /** This stroke erases (the Erase tool, or Shift held). */
    erase: false,
    /** Ctrl+Shift: erases only tiles holding what the brush holds. */
    onlyHeld: false
  })
  const latest = useRef(target)
  latest.current = target

  /** The stroke under way erases (Shift, or the Erase tool); outside a stroke, the tool does. */
  const erasingNow = () => (gesture.current.active ? gesture.current.erase : erase)

  const flush = () => {
    const g = gesture.current
    if (g.rafId !== null) {
      window.cancelAnimationFrame(g.rafId)
      g.rafId = null
    }
    if (g.pending.length > 0 && latest.current) {
      const batch = g.pending
      g.pending = []
      latest.current.paint(batch, g.erase, true)
    }
  }

  const scheduleFlush = () => {
    const g = gesture.current
    if (g.rafId !== null) return
    g.rafId = window.requestAnimationFrame(() => {
      g.rafId = null
      flush()
    })
  }

  useEffect(() => {
    const g = gesture.current
    if (g.rafId !== null) {
      window.cancelAnimationFrame(g.rafId)
      g.rafId = null
    }
    g.active = false
    g.touched.clear()
    g.hovering = false
    g.pending = []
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

  /** The preview of painting `painted`: each tile it would change drawn as it would end up. Returns how many change. */
  const ghost = (painted: number[]): number => {
    preview.clear()
    const draw = preview.context()
    if (!draw || !target || painted.length === 0 || (!erasingNow() && !mode.holding(target))) return 0
    const tiles = target.ghost(painted, erasingNow())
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

  const outline = (c0: number, r0: number, c1: number, r1: number) => {
    const draw = preview.context()
    const span = target && areaShared(cornersArea(c0, r0, c1, r1), target.area)
    if (!draw || !span) return
    draw.strokeStyle = erasingNow() ? colours.alert : colours.accent
    draw.lineWidth = 2
    draw.strokeRect(span.column * tileW - preview.origin.current.x + 1, span.row * tileH - preview.origin.current.y + 1, span.columns * tileW - 2, span.rows * tileH - 2)
  }

  /** The preview of a dragged span from its start to a tile, outlined when the mode outlines. */
  const spanPreview = (spot: PaintSpot, start: PaintTile, to: PaintTile) => {
    ghost(mode.span(spot, start, to))
    if (mode.outlines) outline(start.col, start.row, to.col, to.row)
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

  // The preview and outline under the pointer follow the brush when it changes without the pointer moving.
  useEffect(() => {
    const g = gesture.current
    if (g.active || !g.hovering) return
    ghost(hoverTiles(g.lastCol, g.lastRow))
    showCursor(g.lastCol, g.lastRow, controls.adjusting()?.readout(opts))
  }, [opts.size, opts.shape, opts.falloff, opts.density, target, ...redrawOn])

  const painting = surface.render({
    wheel: (e) => controls.wheel(e),
    dropGesture: () =>
      controls.dropGesture(() => {
        const g = gesture.current
        if (!g.active) return false
        g.active = false
        g.touched.clear()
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
      g.active = true
      g.erase = erasing
      g.onlyHeld = e.shiftKey && (e.ctrlKey || e.metaKey)
      g.startCol = g.lastCol = col
      g.startRow = g.lastRow = row
      g.hovering = false
      g.touched.clear()
      g.pending = []
      preview.around(point.x, point.y)
      preview.clear()
      if (mode.live) {
        ctx.pushUndo()
        for (const tile of mode.span(spot, at, at)) {
          g.touched.add(tile)
          if (!g.onlyHeld || spot.target.holds(tile)) g.pending.push(tile)
        }
        scheduleFlush()
      } else spanPreview(spot, at, at)
      showCursor(col, row, mode.spanBadge(at, at, g.touched.size))
    },
    move: (e, { col, row }) => {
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
      if (!spot || (col === g.lastCol && row === g.lastRow)) return
      const { area } = spot.target
      const to = {
        col: Math.max(area.column, Math.min(area.column + area.columns - 1, col)),
        row: Math.max(area.row, Math.min(area.row + area.rows - 1, row))
      }
      const start = { col: g.startCol, row: g.startRow }
      if (mode.live) {
        for (const tile of mode.span(spot, { col: g.lastCol, row: g.lastRow }, to)) {
          if (!g.touched.has(tile)) {
            g.touched.add(tile)
            if (!g.onlyHeld || spot.target.holds(tile)) g.pending.push(tile)
          }
        }
        if (g.pending.length > 0) scheduleFlush()
      } else spanPreview(spot, start, to)
      showCursor(to.col, to.row, mode.spanBadge(start, to, g.touched.size))
      g.lastCol = to.col
      g.lastRow = to.row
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
      const spot = spotOf()
      if (spot) {
        if (mode.live) flush()
        else {
          const tiles = mode.span(spot, { col: g.startCol, row: g.startRow }, { col: g.lastCol, row: g.lastRow })
          const kept = g.onlyHeld ? tiles.filter((tile) => spot.target.holds(tile)) : tiles
          if (kept.length > 0) spot.target.paint(kept, g.erase, false)
        }
      }
      g.touched.clear()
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
  }, cursorClass)
  return (
    <>
      {under}
      {painting}
      {controls.palette}
    </>
  )
}
