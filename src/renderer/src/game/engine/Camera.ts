import { Container, Rectangle } from 'pixi.js'
import type { Bounds, Point, Size } from '@shared/shapes'
import { liveZoomLimits } from '../../components/maps/LiveMapCamera'
import type { SteeredCamera, View as SteeredView, ZoomLimits } from '../../components/space/ViewCamera'

export interface View {
  x: number
  y: number
  zoom: number
}

const MARGIN = 0.96
const SMOOTH = 14

/** The stage's camera. It can be watched and steered from outside the stage (a minimap) as a `SteeredCamera`. */
export class Camera implements SteeredCamera {
  /** A render group: the graphics card moves everything in it at once, so a pan or zoom never works out each tile's place again. */
  readonly world = new Container({ isRenderGroup: true })
  private now: View = { x: 0, y: 0, zoom: 1 }
  private target: View | null = null
  /** What there is to look over, in the world's pixels; it may start left of or above 0,0. */
  private area: Bounds = { x: 0, y: 0, w: 1, h: 1 }
  /** The tile of the map looked over: it limits how far the view zooms out (`liveZoomLimits`). */
  private tile: Size | null = null
  private screen: Size = { w: 1, h: 1 }
  private readonly watchers = new Set<() => void>()
  /** Where it looks, for what watches it: a new one only when that (or the screen) changes. */
  private seen: SteeredView = { x: 0, y: 0, scale: 1 }
  onSettle: (view: View) => void = () => {}
  onWake?: () => void

  get animating(): boolean {
    return this.target !== null
  }

  get zoom(): number {
    return this.now.zoom
  }

  get current(): View {
    return { ...this.now }
  }

  get view(): SteeredView {
    return this.seen
  }

  get frame(): Size {
    return this.screen
  }

  subscribe(fn: () => void): () => void {
    this.watchers.add(fn)
    return () => this.watchers.delete(fn)
  }

  /** Looks over `area`; for a map drawn from its tiles (`tile`) the view never zooms out past what a live map shows. */
  setArea(area: Bounds, tile: Size | null = null): void {
    this.area = area
    this.tile = tile
  }

  setScreen(screen: Size): void {
    this.screen = screen
    // A bigger screen shows more of the map at the same zoom: the view comes in when that is past the limit.
    const to = this.target ?? this.now
    if (this.tile && this.clampZoom(to.zoom) !== to.zoom) this.set(to)
    else this.told()
  }

  fitView(): View {
    const zoom = Math.min(this.screen.w / this.area.w, this.screen.h / this.area.h) * MARGIN
    return { zoom, x: (this.screen.w - this.area.w * zoom) / 2 - this.area.x * zoom, y: (this.screen.h - this.area.h * zoom) / 2 - this.area.y * zoom }
  }

  /** Whether the whole area may be on screen at once. */
  get fitsWhole(): boolean {
    const { zoom } = this.fitView()
    return this.clampZoom(zoom) === zoom
  }

  private limits(): ZoomLimits {
    const fit = this.fitView().zoom
    const plain = { min: fit / 4, max: fit * 40 }
    return this.tile ? liveZoomLimits(plain, this.screen, this.tile) : plain
  }

  private clampZoom(zoom: number): number {
    const { min, max } = this.limits()
    return Math.min(max, Math.max(min, zoom))
  }

  /** `view` within the zoom limits; held back, it still looks at the same spot. */
  private within(view: View): View {
    const zoom = this.clampZoom(view.zoom)
    const k = zoom / view.zoom
    const x = this.screen.w / 2
    const y = this.screen.h / 2
    return k === 1 ? { ...view } : { zoom, x: x - (x - view.x) * k, y: y - (y - view.y) * k }
  }

  set(view: View, animate = false): void {
    const next = this.within(view)
    if (animate) {
      this.target = next
      this.onWake?.()
      return
    }
    this.target = null
    this.now = next
    this.apply()
    this.onWake?.()
    this.onSettle(this.current)
  }

  fit(animate = true): void {
    this.set(this.fitView(), animate)
  }

  zoomAt(factor: number, at: Point, animate = true): void {
    const from = this.target ?? this.now
    const zoom = this.clampZoom(from.zoom * factor)
    const k = zoom / from.zoom
    this.set({ zoom, x: at.x - (at.x - from.x) * k, y: at.y - (at.y - from.y) * k }, animate)
  }

  panBy(dx: number, dy: number): void {
    const from = this.target ?? this.now
    this.set({ ...from, x: from.x + dx, y: from.y + dy })
  }

  /** Puts `at` in the middle, at `zoom` or the zoom it has now; eased when `ease`. */
  lookAt(at: Point, zoom: number = (this.target ?? this.now).zoom, ease = true): void {
    this.set({ zoom, x: this.screen.w / 2 - at.x * zoom, y: this.screen.h / 2 - at.y * zoom }, ease)
  }

  centerOn(point: Point, animate = true): void {
    this.lookAt(point, undefined, animate)
  }

  toWorld(screen: Point): Point {
    return { x: (screen.x - this.now.x) / this.now.zoom, y: (screen.y - this.now.y) / this.now.zoom }
  }

  visible(): Rectangle {
    const a = this.toWorld({ x: 0, y: 0 })
    return new Rectangle(a.x, a.y, this.screen.w / this.now.zoom, this.screen.h / this.now.zoom)
  }

  update(dt: number): void {
    const t = this.target
    if (!t) return
    const k = 1 - Math.exp(-dt * SMOOTH)
    const v = this.now
    const next = { x: v.x + (t.x - v.x) * k, y: v.y + (t.y - v.y) * k, zoom: v.zoom + (t.zoom - v.zoom) * k }
    const close = Math.abs(next.x - t.x) < 0.5 && Math.abs(next.y - t.y) < 0.5 && Math.abs(next.zoom - t.zoom) < t.zoom * 0.001
    this.now = close ? t : next
    this.apply()
    this.onWake?.()
    if (close) {
      this.target = null
      this.onSettle(this.current)
    }
  }

  private apply(): void {
    this.world.position.set(this.now.x, this.now.y)
    this.world.scale.set(this.now.zoom)
    this.told()
  }

  /** Tells what watches it where it looks now. */
  private told(): void {
    this.seen = { x: this.now.x, y: this.now.y, scale: this.now.zoom }
    for (const fn of this.watchers) fn()
  }
}
