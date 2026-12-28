import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import { useViewArea } from '../space/viewZoom'

export interface MapLoadProgress {
  chunksReady: boolean
  done: number
  total: number
  settled: boolean
}

/**
 * Tracks initial preload readiness for a map canvas so the loading screen stays visible until:
 * 1. Viewport has measured its visible area (`areaReady`),
 * 2. Initial visible chunks have been read from disk (`chunksReady`), and
 * 3. Every visible TileLayer has finished drawing its initial visible pieces or far chunk pictures.
 *
 * Once `settled` latches to `true`, it stays `true` for the rest of the map session so panning,
 * zooming, and editing never flash the loading screen again.
 */
export class MapLoadTracker {
  private areaReady = false
  private chunksReady: boolean
  private readonly layers = new Map<string, { done: number; total: number }>()
  private _settled = false
  private snapshot: MapLoadProgress
  private readonly listeners = new Set<() => void>()

  constructor(needsChunks: boolean) {
    this.chunksReady = !needsChunks
    this.snapshot = { chunksReady: this.chunksReady, done: 0, total: 0, settled: false }
  }

  get settled(): boolean {
    return this._settled
  }

  /** True while the loading curtain is still up — layers may draw eagerly without waiting for idle gaps. */
  get eager(): boolean {
    return !this._settled
  }

  get progress(): MapLoadProgress {
    return this.snapshot
  }

  listen(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  setAreaReady(): void {
    if (this.areaReady || this._settled) return
    this.areaReady = true
    this.recompute()
  }

  setChunksReady(): void {
    if (this.chunksReady || this._settled) return
    this.chunksReady = true
    this.recompute()
  }

  reportLayer(layerId: string, done: number, total: number): void {
    if (this._settled) return
    const prev = this.layers.get(layerId)
    if (prev && prev.done === done && prev.total === total) return
    this.layers.set(layerId, { done, total })
    this.recompute()
  }

  removeLayer(layerId: string): void {
    if (this._settled || !this.layers.has(layerId)) return
    this.layers.delete(layerId)
    this.recompute()
  }

  private recompute(): void {
    let done = 0
    let total = 0
    for (const entry of this.layers.values()) {
      done += entry.done
      total += entry.total
    }
    const allLayersDone = done >= total
    const settled = this._settled || (this.areaReady && this.chunksReady && allLayersDone)
    if (
      settled === this.snapshot.settled &&
      this.chunksReady === this.snapshot.chunksReady &&
      done === this.snapshot.done &&
      total === this.snapshot.total
    ) {
      return
    }
    this._settled = settled
    this.snapshot = { chunksReady: this.chunksReady, done, total, settled }
    for (const fn of [...this.listeners]) fn()
  }
}

export const MapLoadGate = createContext<MapLoadTracker | null>(null)

export const useMapLoadGate = (): MapLoadTracker | null => useContext(MapLoadGate)

export function useMapLoadProgress(tracker: MapLoadTracker | null): MapLoadProgress | null {
  return useSyncExternalStore(
    (fn) => tracker?.listen(fn) ?? (() => undefined),
    () => tracker?.progress ?? null
  )
}

/** Placed inside `Viewport` so the load gate knows the viewport has measured its initial visible area (runs after `TileLayer` layout effects report their piece counts). */
export function MapAreaReadyReporter() {
  const gate = useMapLoadGate()
  const area = useViewArea()
  useEffect(() => {
    if (area) gate?.setAreaReady()
  }, [area, gate])
  return null
}
