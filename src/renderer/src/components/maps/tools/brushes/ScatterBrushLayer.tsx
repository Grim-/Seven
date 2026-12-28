import { useRef } from 'react'
import type { Point } from '@shared/shapes'
import { rgba } from '../../../../lib/cssColors'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { useToolSurface } from '../ToolSurface'
import type { MapToolContext } from '../MapTool'
import { rollMix } from './MapBrush'
import type { ScatterBrush, ScatterBrushOptions, ScatterPlaced, ScatterSpot } from './ScatterBrush'
import { useBrushControls } from './useBrushControls'

const ROUND = { borderRadius: '9999px', clipPath: 'none' }
/** Most tries to fit another spot in the circle per pointer move. */
const FILL_TRIES = 200
/** Map pixels a click may move and still drop just one. */
const CLICK_SLOP = 6

interface Stroke {
  erasing: boolean
  /** Ctrl+Shift: erases only what the brush holds. */
  onlyHeld: boolean
  start: Point
  /** Moved past a click's slop: the stroke fills the brush. */
  dragged: boolean
  spots: ScatterSpot[]
  gone: Set<string>
  placed: ScatterPlaced[]
  /** What this stroke has placed so far (thing keys): it is on the map as it is painted. */
  made: string[]
}

/** A scatter brush on the canvas: its circle under the pointer, strokes that place or (Shift) erase, each thing placed or taken off as it is painted and the stroke one undo step, its palette and held-key settings. */
export function ScatterBrushLayer<Opts extends ScatterBrushOptions, Ctx extends MapToolContext>({ brush, ...props }: ToolProps<Ctx, Opts> & { brush: ScatterBrush<Opts, Ctx> }) {
  const { ctx, opts } = props
  const { colours } = useRoleColours()
  const surface = useToolSurface(ctx)
  const { preview, cursor, tileW } = surface
  const controls = useBrushControls(brush, props)
  const stroke = useRef<Stroke | null>(null)
  const latest = useRef(props)
  latest.current = props

  const radius = () => (latest.current.opts.size * tileW) / 2
  const showCircle = (at: Point) => {
    const r = radius()
    cursor.box(at.x - r, at.y - r, r * 2, r * 2, ROUND)
  }
  /** The squares the one held thing would block here, while not in a stroke. */
  const showBlocks = (at: Point) => {
    const { ctx: now, opts: nowOpts } = latest.current
    const only = nowOpts.mix.length === 1 ? nowOpts.mix[0] : undefined
    preview.around(at.x, at.y)
    preview.clear()
    const draw = preview.context()
    if (!draw || !only) return
    const { w, h } = now.map.tile
    draw.fillStyle = rgba(colours.alert, 0.25)
    draw.strokeStyle = rgba(colours.alert, 0.8)
    draw.lineWidth = 1
    for (const { col, row } of brush.blocks(now, nowOpts, only.value, at)) {
      const x = col * w - preview.origin.current.x
      const y = row * h - preview.origin.current.y
      draw.fillRect(x, y, w, h)
      draw.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
    }
  }
  const readout = (at: Point) => {
    const adjust = controls.adjusting()
    const s = stroke.current
    const text = adjust ? adjust.readout(latest.current.opts) : s ? (s.erasing ? `${s.gone.size} erased` : `${s.spots.length}`) : undefined
    cursor.badge(text, at.x, at.y - radius())
  }

  const erase = (s: Stroke, at: Point) => {
    const r = radius()
    const held = new Set(latest.current.opts.mix.map((m) => m.value))
    const fresh: string[] = []
    for (const p of s.placed) {
      if (s.gone.has(p.key) || Math.hypot(p.at.x - at.x, p.at.y - at.y) > r) continue
      if (s.onlyHeld && (p.value === null || !held.has(p.value))) continue
      fresh.push(p.key)
    }
    if (!fresh.length) return
    // Gone from the map at once; the first ones begin the stroke's undo step and the rest join it.
    latest.current.ctx.removeThings(fresh, s.gone.size > 0)
    for (const key of fresh) s.gone.add(key)
  }

  /** Puts spots on the map now, joining the stroke's undo step once it has one. */
  const put = (s: Stroke, spots: ScatterSpot[]) => {
    if (!spots.length) return
    const { ctx: now, opts: nowOpts } = latest.current
    s.made.push(...brush.place(now, nowOpts, spots, s.made.length > 0))
  }

  /** Fills the circle around `at` with spots at the brush's spacing from every spot of the stroke, placed at once. */
  const fill = (s: Stroke, at: Point) => {
    const { mix, spacing } = latest.current.opts
    const fresh: ScatterSpot[] = []
    const r = radius()
    const apart = Math.max(4, spacing * tileW)
    const tries = Math.min(FILL_TRIES, Math.ceil(((Math.PI * r * r) / (apart * apart)) * 2))
    for (let i = 0; i < tries; i++) {
      const turn = Math.random() * Math.PI * 2
      const reach = r * Math.sqrt(Math.random())
      const spot = { x: Math.round(at.x + Math.cos(turn) * reach), y: Math.round(at.y + Math.sin(turn) * reach) }
      if (s.spots.some((o) => Math.hypot(o.at.x - spot.x, o.at.y - spot.y) < apart)) continue
      const value = rollMix(mix, Math.random())
      if (!value) break
      s.spots.push({ value, at: spot })
      fresh.push({ value, at: spot })
    }
    put(s, fresh)
  }

  const mix = opts.mix
  const held = mix.length === 1 && mix[0] ? brush.held(ctx, opts, mix[0].value) : null

  return (
    <>
      {surface.render(
        {
          dropGesture: () =>
            controls.dropGesture(() => {
              const s = stroke.current
              if (!s) return false
              stroke.current = null
              preview.clear()
              // Dropping a stroke takes back what it placed.
              if (s.made.length) latest.current.ctx.removeThings(s.made, true)
              return true
            }),
          wheel: (e) => controls.wheel(e),
          down: (e, { point }) => {
            if (controls.down(e)) return
            const erasing = e.shiftKey
            if (!erasing && latest.current.opts.mix.length === 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            preview.around(point.x, point.y)
            preview.clear()
            const s: Stroke = {
              erasing,
              onlyHeld: erasing && (e.ctrlKey || e.metaKey),
              start: point,
              dragged: false,
              spots: [],
              gone: new Set(),
              placed: erasing ? brush.placed(latest.current.ctx) : [],
              made: []
            }
            stroke.current = s
            if (erasing) erase(s, point)
            else {
              const value = rollMix(latest.current.opts.mix, Math.random())
              if (value) {
                s.spots.push({ value, at: point })
                put(s, [{ value, at: point }])
              }
            }
            readout(point)
          },
          move: (e, { point }) => {
            showCircle(point)
            if (!controls.move(e)) {
              const s = stroke.current
              if (!s) showBlocks(point)
              else if (s.erasing) erase(s, point)
              else if (s.dragged || Math.hypot(point.x - s.start.x, point.y - s.start.y) > CLICK_SLOP) {
                // A click that barely moves still drops just the one.
                s.dragged = true
                fill(s, point)
              }
            }
            readout(point)
          },
          up: (_e, { point }) => {
            if (controls.up()) return readout(point)
            const s = stroke.current
            stroke.current = null
            preview.clear()
            cursor.badge(undefined, 0, 0)
            if (!s) return
          },
          leave: () => {
            cursor.hide()
            cursor.badge(undefined, 0, 0)
            if (!stroke.current) preview.clear()
          }
        },
        'border-accent bg-accent/10',
        undefined,
        held
      )}
      {controls.palette}
    </>
  )
}
