import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Application, type Ticker } from 'pixi.js'
import type { VfxPrefab } from '@shared/vfx'
import { cn } from '../lib/cn'
import { noteFailure } from '../store/problems'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../store/vfxPrefabs'
import type { Point2D } from '@shared/vfx/motion'
import { VfxEngine, type VfxDispatchOptions, type VfxEngineStats, type VfxPlayContext } from './VfxEngine'

export interface VfxLoopingSpec {
  key: string
  prefabId: string
  intensity?: number
  scale?: number
  /** Normalized 0..1 position (defaults to center 0.5, 0.5). */
  normX?: number
  normY?: number
  /** Optional dynamic screen-space anchor callback (takes precedence over normX/normY; return null when offscreen). */
  anchor?: () => Point2D | null
  /** Optional entity/actor/buff ID owning this looping aura for event routing. */
  ownerId?: string
  /** Optional subscriber tags for event routing. */
  tags?: string[]
}

export interface VfxHostHandle {
  playPrefab: (prefabOrId: VfxPrefab | string, ctx: VfxPlayContext) => number | null
  emitEvent: (eventName: string, opts?: VfxDispatchOptions) => number
  stop: (handleId: number, immediate?: boolean) => void
  clear: () => void
  getStats: () => VfxEngineStats
  getSize: () => { width: number; height: number }
}

const EMPTY_LOOPING: readonly VfxLoopingSpec[] = []

/**
 * Single PixiJS v8 GPU VFX Viewport Host.
 * - One `PIXI.Application` per mounted stage viewport (never 1 canvas per effect).
 * - Auto-pauses ticker when offscreen (`IntersectionObserver`), hidden (`visibilityState`), or idle (0% CPU/GPU).
 * - Full deterministic teardown on unmount (stops ticker, disconnects observers, destroys filters/containers,
 *   never destroys shared cached textures, and explicitly releases the WebGL context).
 */
export const PixiVfxHost = forwardRef<
  VfxHostHandle,
  {
    looping?: readonly VfxLoopingSpec[]
    paused?: boolean
    maxParticles?: number
    onStats?: (stats: VfxEngineStats & { fps: number }) => void
    className?: string
  }
>(function PixiVfxHost({ looping = EMPTY_LOOPING, paused = false, maxParticles = 2500, onStats, className }, ref) {
  const hostRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<VfxEngine | null>(null)
  const appRef = useRef<Application | null>(null)
  const sizeRef = useRef({ width: 800, height: 450 })
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const visibleRef = useRef(true)
  const onStatsRef = useRef(onStats)
  onStatsRef.current = onStats
  const loopingHandlesRef = useRef<Map<string, { handleId: number; prefabId: string }>>(new Map())
  const loopingAnchorsRef = useRef<Map<string, () => Point2D | null>>(new Map())
  const pendingPlaysRef = useRef<Array<{ prefab: VfxPrefab; ctx: VfxPlayContext }>>([])
  const wakeTickerRef = useRef<() => void>(() => undefined)

  const prefabs = useVfxPrefabStore((s) => s.prefabs)

  useEffect(() => {
    ensureVfxPrefabStoreLoaded()
  }, [])

  // Mount & deterministic teardown of PixiJS v8 Application
  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    let alive = true
    let initialized = false
    let tickFn: ((ticker: Ticker) => void) | null = null
    let statsAccumMs = 0
    let lastStatsSig = ''

    const emitStatsIfChanged = (fps: number) => {
      if (!onStatsRef.current) return
      const s = vfx.getStats()
      const sig = `${fps}:${s.activeParticles}:${s.pooledParticles}:${s.activeInstances}`
      if (sig === lastStatsSig) return
      lastStatsSig = sig
      onStatsRef.current({ ...s, fps })
    }

    const vfx = new VfxEngine({
      resolvePrefab: (id) => useVfxPrefabStore.getState().resolve(id),
      maxParticles
    })
    engineRef.current = vfx

    const app = new Application()
    appRef.current = app

    const syncTickerState = () => {
      if (!initialized || !alive) return
      const shouldRun =
        !pausedRef.current &&
        visibleRef.current &&
        document.visibilityState !== 'hidden' &&
        vfx.hasActiveWork()
      if (shouldRun && !app.ticker.started) app.ticker.start()
      else if (!shouldRun && app.ticker.started) app.ticker.stop()
    }
    wakeTickerRef.current = syncTickerState

    const init = async () => {
      const rect = el.getBoundingClientRect()
      const initW = Math.max(16, Math.round(rect.width || 800))
      const initH = Math.max(16, Math.round(rect.height || 450))
      sizeRef.current = { width: initW, height: initH }
      vfx.resize(initW, initH)

      try {
        await app.init({
          width: initW,
          height: initH,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: Math.min(2, window.devicePixelRatio || 1),
          powerPreference: 'high-performance'
        })
      } catch (err) {
        noteFailure('vfx', 'Could not initialize VFX canvas')(err)
        return
      }

      if (!alive) {
        teardownApp(app)
        return
      }

      initialized = true
      app.canvas.style.width = '100%'
      app.canvas.style.height = '100%'
      app.canvas.style.display = 'block'
      app.canvas.style.pointerEvents = 'none'
      el.appendChild(app.canvas)
      app.stage.addChild(vfx.root)

      // Flush any play requests queued during async WebGL init
      for (const q of pendingPlaysRef.current.splice(0)) {
        vfx.play(q.prefab, q.ctx)
      }

      tickFn = (ticker: Ticker) => {
        if (!alive || pausedRef.current || !visibleRef.current) return
        const dtSec = Math.min(0.05, ticker.deltaMS * 0.001)
        vfx.step(dtSec)
        if (onStatsRef.current) {
          statsAccumMs += ticker.deltaMS
          if (statsAccumMs >= 200) {
            statsAccumMs = 0
            emitStatsIfChanged(Math.round(ticker.FPS))
          }
        }
        if (!vfx.hasActiveWork()) {
          app.ticker.stop()
          emitStatsIfChanged(0)
        }
      }
      app.ticker.add(tickFn)
      syncTickerState()
    }

    const resizeObs = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (!box) return
      const w = Math.max(16, Math.round(box.width))
      const h = Math.max(16, Math.round(box.height))
      if (w === sizeRef.current.width && h === sizeRef.current.height) return
      sizeRef.current = { width: w, height: h }
      vfx.resize(w, h)
      if (initialized && alive) {
        app.renderer.resize(w, h)
      }
    })
    resizeObs.observe(el)

    const interObs = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries.some((e) => e.isIntersecting)
        syncTickerState()
      },
      { threshold: 0 }
    )
    interObs.observe(el)

    const onVisibility = () => syncTickerState()
    document.addEventListener('visibilitychange', onVisibility)

    void init()

    return () => {
      alive = false
      resizeObs.disconnect()
      interObs.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      loopingHandlesRef.current.clear()
      loopingAnchorsRef.current.clear()
      pendingPlaysRef.current.length = 0
      vfx.dispose()
      engineRef.current = null
      if (initialized) {
        if (tickFn) app.ticker.remove(tickFn)
        app.ticker.stop()
        teardownApp(app)
      }
      appRef.current = null
    }
  }, [maxParticles])

  useEffect(() => {
    wakeTickerRef.current()
  }, [paused])

  // Reconcile declarative looping prefabs (weather, ambient, attached props)
  useEffect(() => {
    const vfx = engineRef.current
    if (!vfx) return
    const nextKeys = new Set(looping.map((l) => l.key))

    // Stop removed looping layers
    for (const [k, entry] of loopingHandlesRef.current.entries()) {
      if (!nextKeys.has(k)) {
        vfx.stop(entry.handleId, false)
        loopingHandlesRef.current.delete(k)
        loopingAnchorsRef.current.delete(k)
      }
    }

    // Spawn or update active looping layers
    for (const spec of looping) {
      const nx = spec.normX ?? 0.5
      const ny = spec.normY ?? 0.5
      const nextAnchor = spec.anchor ?? (() => ({ x: sizeRef.current.width * nx, y: sizeRef.current.height * ny }))
      loopingAnchorsRef.current.set(spec.key, nextAnchor)

      const existing = loopingHandlesRef.current.get(spec.key)
      if (existing && existing.prefabId === spec.prefabId) {
        vfx.setInstanceIntensity(existing.handleId, spec.intensity ?? 1)
        vfx.setInstanceScale(existing.handleId, spec.scale ?? 1)
        continue
      }
      if (existing) {
        vfx.stop(existing.handleId, true)
        loopingHandlesRef.current.delete(spec.key)
      }
      const prefab = useVfxPrefabStore.getState().resolve(spec.prefabId)
      if (!prefab) continue
      const initial = nextAnchor() ?? { x: sizeRef.current.width * nx, y: sizeRef.current.height * ny }
      const key = spec.key
      const handleId = vfx.play(prefab, {
        origin: initial,
        anchor: () => loopingAnchorsRef.current.get(key)?.() ?? null,
        intensity: spec.intensity ?? 1,
        scale: spec.scale ?? 1,
        ownerId: spec.ownerId,
        tags: spec.tags
      })
      if (handleId !== null) {
        loopingHandlesRef.current.set(spec.key, { handleId, prefabId: spec.prefabId })
      }
    }
    wakeTickerRef.current()
  }, [looping, prefabs])

  useImperativeHandle(ref, () => ({
    playPrefab: (prefabOrId, ctx) => {
      const prefab =
        typeof prefabOrId === 'string' ? useVfxPrefabStore.getState().resolve(prefabOrId) : prefabOrId
      if (!prefab) return null
      const vfx = engineRef.current
      if (!vfx) {
        if (pendingPlaysRef.current.length >= 64) pendingPlaysRef.current.shift()
        pendingPlaysRef.current.push({ prefab, ctx })
        return null
      }
      vfx.refreshTheme()
      const handleId = vfx.play(prefab, ctx)
      wakeTickerRef.current()
      return handleId
    },
    emitEvent: (eventName, opts) => {
      const vfx = engineRef.current
      if (!vfx) return 0
      const count = vfx.dispatchEvent(eventName, opts)
      if (count > 0) wakeTickerRef.current()
      return count
    },
    stop: (handleId, immediate = false) => {
      engineRef.current?.stop(handleId, immediate)
    },
    clear: () => {
      loopingHandlesRef.current.clear()
      loopingAnchorsRef.current.clear()
      engineRef.current?.clear()
    },
    getStats: () =>
      engineRef.current?.getStats() ?? {
        activeParticles: 0,
        pooledParticles: 0,
        activeInstances: 0,
        maxParticles
      },
    getSize: () => ({ ...sizeRef.current })
  }))

  return <div ref={hostRef} className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} />
})

function teardownApp(app: Application): void {
  const canvas = app.canvas
  const gl =
    canvas?.getContext('webgl2') ??
    canvas?.getContext('webgl') ??
    null
  try {
    app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false })
  } catch (err) {
    noteFailure('vfx', 'Could not destroy VFX renderer cleanly')(err)
  }
  try {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch (err) {
    noteFailure('vfx', 'Could not release VFX WebGL context')(err)
  }
}
