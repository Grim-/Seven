import { useEffect, useRef, useState } from 'react'
import { isVfxPrefabLooping, type VfxPrefab } from '@shared/vfx'
import { cn } from '../../lib/cn'
import { PixiVfxHost, type VfxHostHandle } from '../../vfx'
import { getCachedVfxThumbnail, requestVfxThumbnail } from '../../vfx/vfxThumbnails'

/**
 * Renders a real GPU particle preview of a VFX prefab:
 * - Static state: cached offscreen PixiJS rendered frame (1 shared WebGL context for the entire grid).
 * - Hover (`live`): debounced so fast cursor sweeps never spin up/tear down WebGL contexts, and
 *   keeps the cached snapshot underneath until the live PixiJS host has rendered its first frame
 *   (preventing uninitialized-canvas white flashes).
 */
export function VfxPreviewThumb({
  prefab,
  cacheKey,
  live
}: {
  prefab: VfxPrefab | null
  cacheKey: string
  live: boolean
}) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => getCachedVfxThumbnail(cacheKey))
  const [mountLive, setMountLive] = useState(false)
  const [liveReady, setLiveReady] = useState(false)
  const hostRef = useRef<VfxHostHandle>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const cached = getCachedVfxThumbnail(cacheKey)
    if (cached) {
      setThumbUrl(cached)
      return
    }
    if (!prefab) return
    let cancelled = false
    void requestVfxThumbnail(cacheKey, prefab).then((url) => {
      if (!cancelled && url) setThumbUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [cacheKey, prefab])

  // Debounce hover mount so rapid mouse-over/out across cards never flashes WebGL canvases
  useEffect(() => {
    if (!live || !prefab) {
      setLiveReady(false)
      setMountLive(false)
      return
    }
    const timer = window.setTimeout(() => setMountLive(true), 120)
    return () => window.clearTimeout(timer)
  }, [live, prefab])

  // Play live animated particle system once mounted, then reveal smoothly after first frame
  useEffect(() => {
    if (!mountLive || !prefab) return
    let cancelled = false
    let raf1 = 0
    let raf2 = 0

    const fire = () => {
      const host = hostRef.current
      if (!host) return
      const rect = containerRef.current?.getBoundingClientRect()
      const w = Math.max(80, Math.round(rect?.width || 300))
      const h = Math.max(60, Math.round(rect?.height || 128))
      const isProjectile = prefab.space === 'projectile'
      host.clear()
      host.playPrefab(prefab, {
        origin: isProjectile ? { x: w * 0.16, y: h * 0.68 } : { x: w * 0.5, y: h * 0.54 },
        target: isProjectile ? { x: w * 0.84, y: h * 0.32 } : undefined,
        scale: 0.72,
        intensity: 1
      })
      if (!cancelled) {
        raf1 = window.requestAnimationFrame(() => {
          raf2 = window.requestAnimationFrame(() => {
            if (!cancelled) setLiveReady(true)
          })
        })
      }
    }

    const startTimer = window.setTimeout(fire, 45)
    const looping = isVfxPrefabLooping(prefab)
    const repeatTimer = looping ? null : window.setInterval(fire, 1500)

    return () => {
      cancelled = true
      window.clearTimeout(startTimer)
      if (repeatTimer !== null) window.clearInterval(repeatTimer)
      if (raf1) window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      hostRef.current?.clear()
    }
  }, [mountLive, prefab])

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-bg">
      {/* Subtle stage grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--color-line) 1px, transparent 1px), linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
      />

      {/* Cached GPU-rendered particle snapshot stays visible until live Pixi host is ready */}
      {thumbUrl && (
        <img
          src={thumbUrl}
          alt=""
          draggable={false}
          className={cn(
            'pointer-events-none h-full w-full object-contain transition-opacity duration-150',
            liveReady ? 'opacity-0' : 'opacity-100'
          )}
        />
      )}

      {/* Live interactive PixiJS particle system on sustained hover (hidden until first painted frame) */}
      {mountLive && prefab && (
        <div className={cn('pointer-events-none absolute inset-0 transition-opacity duration-150', liveReady ? 'opacity-100' : 'opacity-0')}>
          <PixiVfxHost ref={hostRef} maxParticles={600} className="inset-0" />
        </div>
      )}
    </div>
  )
}
