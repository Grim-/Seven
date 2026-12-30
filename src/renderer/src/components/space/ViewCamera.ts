import type { Point, Size } from '@shared/shapes'

/** Where a viewport looks: its pan (screen pixels) and scale. */
export interface View {
  x: number
  y: number
  scale: number
}

/** How far a viewport may zoom out (`min`) and in (`max`), as scales. */
export interface ZoomLimits {
  min: number
  max: number
}

/** What a `Viewport` lets its camera do; the viewport holds every move inside the camera's limits and edge. */
export interface CameraDriver {
  view(): View | null
  frame(): Size | null
  /** Moves the view to `next`, eased when `ease`, and keeps it as the view's place. */
  go(next: View, ease: boolean): void
  /** Eases back to the whole of what is shown. */
  fit(): void
}

/** What a minimap needs of a camera, a viewport's or Play's stage: where it looks, to hear when that moves, and to look elsewhere. */
export type SteeredCamera = Pick<ViewCamera, 'view' | 'frame' | 'subscribe' | 'lookAt'>

/** A camera to steer with: the frame fitted to this box of what is shown, with some room around it. */
export interface ViewBox {
  x: number
  y: number
  w: number
  h: number
}

const BOX_ROOM = 0.8

/**
 * A viewport's camera as something to steer from outside it (keys, buttons, a minimap) and to watch. Attach it to one
 * `Viewport` (`camera`); until then every move does nothing. Its limits and edge are the viewport's: a subclass for a
 * kind of space sets its own.
 */
export class ViewCamera {
  private driver: CameraDriver | null = null
  private readonly listeners = new Set<() => void>()
  private readonly motionListeners = new Set<() => void>()
  private _moving = false

  /** Whether the middle of the view stays on what is shown, the edge holding it back softly. */
  get holdsEdge(): boolean {
    return false
  }

  /** True while the attached `Viewport` is actively panning, pinching, wheel-zooming, carrying, or flying. */
  get moving(): boolean {
    return this._moving
  }

  setMoving(active: boolean): void {
    if (this._moving === active) return
    this._moving = active
    for (const fn of [...this.motionListeners]) fn()
  }

  subscribeMotion(fn: () => void): () => void {
    this.motionListeners.add(fn)
    return () => this.motionListeners.delete(fn)
  }

  /** How far the view may zoom, given the fitted view of the whole. */
  limits(fit: View, _frame: Size): ZoomLimits {
    return { min: fit.scale / 4, max: fit.scale * 40 }
  }

  attach(driver: CameraDriver): () => void {
    this.driver = driver
    this.report()
    return () => {
      if (this.driver === driver) {
        this.driver = null
        this.setMoving(false)
      }
    }
  }

  /** The viewport tells its camera the view moved. */
  report(): void {
    for (const fn of this.listeners) fn()
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  get view(): View | null {
    return this.driver?.view() ?? null
  }

  get frame(): Size | null {
    return this.driver?.frame() ?? null
  }

  /** Looks further by this many screen pixels (right and down are positive). */
  panBy(dx: number, dy: number): void {
    const v = this.view
    if (v) this.driver?.go({ ...v, x: v.x - dx, y: v.y - dy }, false)
  }

  /** Zooms by `factor` about the middle of the frame. */
  zoomBy(factor: number, ease = false): void {
    const v = this.view
    const f = this.frame
    if (!v || !f) return
    const scale = v.scale * factor
    const k = scale / v.scale
    this.driver?.go({ scale, x: f.w / 2 - (f.w / 2 - v.x) * k, y: f.h / 2 - (f.h / 2 - v.y) * k }, ease)
  }

  fit(): void {
    this.driver?.fit()
  }

  /** Puts `at` (in what is shown) in the middle, at `scale` or the zoom it has now; eased when `ease`. */
  lookAt(at: Point, scale?: number, ease = true): void {
    const v = this.view
    const f = this.frame
    if (!v || !f) return
    const s = scale ?? v.scale
    this.driver?.go({ scale: s, x: f.w / 2 - at.x * s, y: f.h / 2 - at.y * s }, ease)
  }

  /** Eases to show `box` whole, with some room around it. */
  lookAtBox(box: ViewBox): void {
    const f = this.frame
    if (!f) return
    const scale = Math.min(f.w / Math.max(box.w, 1), f.h / Math.max(box.h, 1)) * BOX_ROOM
    this.lookAt({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, scale)
  }
}
