import { useMemo } from 'react'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapToolContext } from '../MapTool'
import { rollMix } from './MapBrush'
import type { PropBrush, PropBrushOptions } from './PropBrush'
import { boxScatterPoints, lineScatterPoints, scatterRand, type ScatterSpot } from './ScatterBrush'

/** How tall the picture is, in pixels, and how many times wider than tall the part props are placed in is. */
const HEIGHT_PX = 86
const ASPECT = 1.6
const SEED = 7
/** The most steps of the spacing shown across the circle, a row and a box, so a dense brush never draws thousands of props. */
const CIRCLE_STEPS = 9
const ROW_STEPS = 30
const BOX_STEPS = { across: 12, down: 7 }

/** The prop brush drawn as it is set: the props it holds placed in its mode, at its size, spacing, scale and turn. */
export function PropBrushSample({ brush, ctx, opts }: ToolProps<MapToolContext, PropBrushOptions> & { brush: PropBrush }) {
  const { w: tileW, h: tileH } = ctx.map.tile
  const mode = opts.placeMode ?? 'scatter'
  const across = Math.min(opts.size, opts.spacing * CIRCLE_STEPS)
  const tall = Math.max(5, mode === 'scatter' ? across + 2 : 0, brush.tallest(ctx, opts) / tileH + 1)
  const step = opts.spacing * tileW

  const spots = useMemo<ScatterSpot[]>(() => {
    const roll = (value: string, at: { x: number; y: number }, i: number, angle?: number) => brush.rollSpot(opts, value, at, (salt) => scatterRand(i, salt, SEED), angle)
    const half = (tiles: number, steps: number) => (Math.min(tiles, opts.spacing * steps) * tileW) / 2
    const place = (points: { x: number; y: number }[], angle?: number) =>
      points.flatMap((at, i) => {
        const value = rollMix(opts.mix, scatterRand(i, 3, SEED))
        return value ? [roll(value, at, i, angle)] : []
      })
    if (mode === 'line') {
      const reach = half(tall * ASPECT - 1, ROW_STEPS)
      const row = lineScatterPoints({ x: -reach, y: 0 }, { x: reach, y: 0 }, step)
      return place(row.points, row.angleDeg)
    }
    if (mode === 'box') {
      const corner = { x: half(tall * ASPECT - 1, BOX_STEPS.across), y: half(tall - 1, BOX_STEPS.down) }
      return place(boxScatterPoints({ x: -corner.x, y: -corner.y }, corner, step, ctx.gridSnap, SEED))
    }
    const reach = (across * tileW) / 2
    const inside = boxScatterPoints({ x: -reach, y: -reach }, { x: reach, y: reach }, step, false, SEED).filter((p) => Math.hypot(p.x, p.y) <= reach)
    return place(inside.length ? inside : [{ x: 0, y: 0 }])
  }, [brush, opts, mode, across, tall, step, tileW, ctx.gridSnap])

  const ring = across * tileW
  return (
    <div className="relative h-full overflow-hidden">
      {spots.length === 0 ? (
        <div className="flex h-full items-center justify-center font-ui text-[11px] text-faint">Pick a prop</div>
      ) : (
        <div style={{ transform: `scale(${HEIGHT_PX / (tall * tileH)})` }} className="absolute left-1/2 top-1/2">
          {mode === 'scatter' && <div style={{ left: -ring / 2, top: -ring / 2, width: ring, height: ring }} className="absolute rounded-full border border-dashed border-accent/60" />}
          {spots.map((spot, i) => (
            <div key={i} style={{ left: spot.at.x, top: spot.at.y }} className="absolute">
              {brush.preview(ctx, opts, spot)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
