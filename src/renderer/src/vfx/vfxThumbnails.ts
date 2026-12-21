import { Application } from 'pixi.js'
import type { VfxPrefab } from '@shared/vfx'
import { useVfxPrefabStore } from '../store/vfxPrefabs'
import { VfxEngine } from './VfxEngine'

const THUMB_W = 320
const THUMB_H = 140
const MAX_CACHE = 120

const thumbCache = new Map<string, string>()

interface QueueJob {
  key: string
  prefab: VfxPrefab
  resolve: (url: string | null) => void
}

const queue: QueueJob[] = []
let processing = false
let idleTimer: number | null = null
let sharedApp: Application | null = null
let sharedEngine: VfxEngine | null = null

function destroyOffscreen(): void {
  if (idleTimer !== null) {
    window.clearTimeout(idleTimer)
    idleTimer = null
  }
  sharedEngine?.clear()
  sharedEngine = null
  const app = sharedApp
  sharedApp = null
  if (!app) return
  const canvas = app.canvas
  const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl') ?? null
  try {
    app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false })
  } catch {
    // Already destroyed
  }
  try {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    // Context already lost
  }
}

async function ensureOffscreen(): Promise<{ app: Application; vfx: VfxEngine } | null> {
  if (idleTimer !== null) {
    window.clearTimeout(idleTimer)
    idleTimer = null
  }
  if (sharedApp && sharedEngine) return { app: sharedApp, vfx: sharedEngine }

  const app = new Application()
  try {
    await app.init({
      width: THUMB_W,
      height: THUMB_H,
      backgroundAlpha: 0,
      antialias: true,
      resolution: 1,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    })
  } catch {
    return null
  }
  app.ticker.stop()

  const vfx = new VfxEngine({
    resolvePrefab: (id) => useVfxPrefabStore.getState().resolve(id),
    maxParticles: 600
  })
  vfx.resize(THUMB_W, THUMB_H)
  app.stage.addChild(vfx.root)

  sharedApp = app
  sharedEngine = vfx
  return { app, vfx }
}

function renderOne(app: Application, vfx: VfxEngine, prefab: VfxPrefab): string | null {
  vfx.clear()
  vfx.refreshTheme()
  vfx.resize(THUMB_W, THUMB_H)

  const isProjectile = prefab.space === 'projectile'
  vfx.play(prefab, {
    origin: isProjectile ? { x: THUMB_W * 0.18, y: THUMB_H * 0.66 } : { x: THUMB_W * 0.5, y: THUMB_H * 0.54 },
    target: isProjectile ? { x: THUMB_W * 0.82, y: THUMB_H * 0.34 } : undefined,
    scale: 0.72,
    intensity: 1
  })

  // Step forward so particles, trails, and glows are fully visible in the captured frame
  const dt = 0.025
  const steps = isProjectile ? 14 : 26
  for (let i = 0; i < steps; i += 1) {
    vfx.step(dt)
  }

  app.renderer.render(app.stage)
  let url: string | null = null
  try {
    url = app.canvas.toDataURL('image/png')
  } catch {
    url = null
  }
  vfx.clear()
  return url
}

async function drainQueue(): Promise<void> {
  if (processing) return
  processing = true
  try {
    while (queue.length > 0) {
      const job = queue.shift()!
      const cached = thumbCache.get(job.key)
      if (cached) {
        job.resolve(cached)
        continue
      }
      const env = await ensureOffscreen()
      if (!env) {
        job.resolve(null)
        continue
      }
      const url = renderOne(env.app, env.vfx, job.prefab)
      if (url) {
        if (thumbCache.size >= MAX_CACHE) {
          const oldest = thumbCache.keys().next().value
          if (oldest) thumbCache.delete(oldest)
        }
        thumbCache.set(job.key, url)
      }
      job.resolve(url)
      // Yield briefly between cards so scrolling/UI stays silky smooth
      await new Promise<void>((r) => window.setTimeout(r, 0))
    }
  } finally {
    processing = false
    if (queue.length === 0) {
      idleTimer = window.setTimeout(destroyOffscreen, 600)
    }
  }
}

export function getCachedVfxThumbnail(key: string): string | null {
  return thumbCache.get(key) ?? null
}

/**
 * Renders a real GPU particle preview frame for a VFX prefab using a single shared offscreen
 * PixiJS application, caching the result by key and releasing the WebGL context when idle.
 */
export function requestVfxThumbnail(key: string, prefab: VfxPrefab): Promise<string | null> {
  const cached = thumbCache.get(key)
  if (cached) return Promise.resolve(cached)
  return new Promise((resolve) => {
    queue.push({ key, prefab, resolve })
    void drainQueue()
  })
}
