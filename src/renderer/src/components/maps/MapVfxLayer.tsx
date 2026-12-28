import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MAX_MAP_VFX_EMITTERS } from '@shared/game/components/vfx/VfxEmitter'
import { collectMapVfxEmitters } from '@shared/mapVfxEmitters'
import type { MapSpace } from '@shared/maps'
import { on } from '../../lib/ipc'
import { PixiVfxHost, type VfxHostHandle, type VfxLoopingSpec } from '../../vfx'

const OFFSCREEN_MARGIN_PX = 240
const BURST_IDLE_UNMOUNT_MS = 6000

/**
 * Single memory-safe GPU VFX overlay for a live `MapCanvas`.
 * - Zero WebGL contexts when a map has no looping `VfxEmitter` pieces and no active bursts.
 * - Strictly bounded to `MAX_MAP_VFX_EMITTERS` (32) and culls emitters outside the viewport.
 * - Tracks pan/zoom via `originRef` in-place (zero React re-renders or instance respawns on pan/zoom).
 * - Also plays one-shot `play.vfx` events from Logic Boards (`Play Effect`) with automatic idle teardown.
 */
export function MapVfxLayer({
  map,
  originRef,
  zoom = 1
}: {
  map: MapSpace
  originRef: RefObject<HTMLDivElement | null>
  zoom?: number
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<VfxHostHandle>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom

  const emitters = useMemo(
    () => collectMapVfxEmitters(map.layers, MAX_MAP_VFX_EMITTERS),
    [map.layers]
  )

  const [burstActive, setBurstActive] = useState(false)
  const burstTimerRef = useRef<number | null>(null)
  const pendingBurstRef = useRef<{ prefabId: string; x: number; y: number; intensity: number } | null>(null)

  const projectPoint = (mapX: number, mapY: number): { x: number; y: number } | null => {
    const wrap = wrapRef.current
    const origin = originRef.current
    if (!wrap || !origin) return null
    const wrapRect = wrap.getBoundingClientRect()
    const origRect = origin.getBoundingClientRect()
    const z = zoomRef.current || 1
    const sx = origRect.left - wrapRect.left + mapX * z
    const sy = origRect.top - wrapRect.top + mapY * z
    if (
      sx < -OFFSCREEN_MARGIN_PX ||
      sy < -OFFSCREEN_MARGIN_PX ||
      sx > wrapRect.width + OFFSCREEN_MARGIN_PX ||
      sy > wrapRect.height + OFFSCREEN_MARGIN_PX
    ) {
      return null
    }
    return { x: sx, y: sy }
  }

  // Subscribe to live Logic Board `play.vfx` bursts with deterministic cleanup
  useEffect(() => {
    const off = on('play.vfx', (ev) => {
      if (!ev.prefabId) return
      const [px, py] = ev.position ?? [0, 0]
      setBurstActive(true)
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current)
      burstTimerRef.current = window.setTimeout(() => {
        burstTimerRef.current = null
        setBurstActive(false)
      }, BURST_IDLE_UNMOUNT_MS)

      const host = hostRef.current
      if (host) {
        const pt = projectPoint(px, py)
        if (pt) {
          host.playPrefab(ev.prefabId, {
            origin: pt,
            scale: Math.max(0.3, Math.min(3, zoomRef.current || 1)),
            intensity: ev.intensity ?? 1
          })
        }
      } else {
        pendingBurstRef.current = { prefabId: ev.prefabId, x: px, y: py, intensity: ev.intensity ?? 1 }
      }
    })
    return () => {
      off()
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current)
        burstTimerRef.current = null
      }
      pendingBurstRef.current = null
    }
  }, [])

  // Flush a queued burst as soon as PixiVfxHost mounts
  useEffect(() => {
    if (!burstActive || !pendingBurstRef.current || !hostRef.current) return
    const queued = pendingBurstRef.current
    pendingBurstRef.current = null
    const pt = projectPoint(queued.x, queued.y)
    if (pt) {
      hostRef.current.playPrefab(queued.prefabId, {
        origin: pt,
        scale: Math.max(0.3, Math.min(3, zoomRef.current || 1)),
        intensity: queued.intensity
      })
    }
  }, [burstActive])

  const looping = useMemo<VfxLoopingSpec[]>(
    () =>
      emitters.map((em) => ({
        key: em.key,
        prefabId: em.prefabId,
        scale: em.scale * Math.max(0.35, Math.min(2.5, zoom)),
        intensity: em.intensity,
        ownerId: em.objectId,
        anchor: () => projectPoint(em.x, em.y)
      })),
    [emitters, zoom]
  )

  if (emitters.length === 0 && !burstActive) return null

  return (
    <div ref={wrapRef} className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
      <PixiVfxHost ref={hostRef} looping={looping} maxParticles={1800} />
    </div>
  )
}
