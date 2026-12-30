import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MAX_MAP_VFX_EMITTERS } from '@shared/game/components/vfx/VfxEmitter'
import { collectMapVfxEmitters } from '@shared/mapVfxEmitters'
import type { MapSpace } from '@shared/maps'
import { on } from '../../lib/ipc'
import type { ViewCamera } from '../space/ViewCamera'
import { PixiVfxHost, type VfxHostHandle, type VfxLoopingSpec } from '../../vfx'

const OFFSCREEN_MARGIN_PX = 240
const BURST_IDLE_UNMOUNT_MS = 6000

/**
 * Single memory-safe GPU VFX overlay for a live `MapCanvas`.
 * - Zero WebGL contexts when a map has no looping `VfxEmitter` pieces and no active bursts.
 * - Strictly bounded to `MAX_MAP_VFX_EMITTERS` (32) and culls emitters outside the viewport.
 * - Projects emitter positions directly from `camera.view` + cached frame dimensions (zero per-frame
 *   `getBoundingClientRect()` DOM reflows) and keeps `looping` stable across zoom ticks.
 * - Also plays one-shot `play.vfx` events from Logic Boards (`Play Effect`) with automatic idle teardown.
 */
export function MapVfxLayer({
  map,
  originRef,
  camera,
  zoom = 1
}: {
  map: MapSpace
  originRef: RefObject<HTMLDivElement | null>
  camera?: ViewCamera
  zoom?: number
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<VfxHostHandle>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const cameraRef = useRef(camera)
  cameraRef.current = camera
  const wrapSizeRef = useRef({ width: 0, height: 0 })

  const emitters = useMemo(
    () => collectMapVfxEmitters(map.layers, MAX_MAP_VFX_EMITTERS),
    [map.layers]
  )

  const [burstActive, setBurstActive] = useState(false)
  const burstTimerRef = useRef<number | null>(null)
  const pendingBurstRef = useRef<{ prefabId: string; x: number; y: number; intensity: number } | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      wrapSizeRef.current = { width: el.clientWidth, height: el.clientHeight }
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [emitters.length > 0 || burstActive])

  const projectPoint = (mapX: number, mapY: number): { x: number; y: number } | null => {
    const cam = cameraRef.current
    const v = cam?.view
    const f = cam?.frame
    if (v && f) {
      const sx = v.x + mapX * v.scale
      const sy = v.y + mapY * v.scale
      if (
        sx < -OFFSCREEN_MARGIN_PX ||
        sy < -OFFSCREEN_MARGIN_PX ||
        sx > f.w + OFFSCREEN_MARGIN_PX ||
        sy > f.h + OFFSCREEN_MARGIN_PX
      ) {
        return null
      }
      return { x: sx, y: sy }
    }
    const wrap = wrapRef.current
    const origin = originRef.current
    if (!wrap || !origin) return null
    const wrapRect = wrap.getBoundingClientRect()
    const origRect = origin.getBoundingClientRect()
    const z = zoomRef.current || 1
    const sx = origRect.left - wrapRect.left + mapX * z
    const sy = origRect.top - wrapRect.top + mapY * z
    const w = wrapSizeRef.current.width || wrapRect.width
    const h = wrapSizeRef.current.height || wrapRect.height
    if (
      sx < -OFFSCREEN_MARGIN_PX ||
      sy < -OFFSCREEN_MARGIN_PX ||
      sx > w + OFFSCREEN_MARGIN_PX ||
      sy > h + OFFSCREEN_MARGIN_PX
    ) {
      return null
    }
    return { x: sx, y: sy }
  }

  // Subscribe to live Logic Board `play.vfx` bursts with deterministic cleanup
  useEffect(() => {
    const off = on('play.vfx', (ev) => {
      if (!ev.prefabId || ev.map !== map.id) return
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
            scale: Math.max(0.3, Math.min(3, cameraRef.current?.view?.scale ?? (zoomRef.current || 1))),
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
  }, [map.id])

  // Flush a queued burst as soon as PixiVfxHost mounts
  useEffect(() => {
    if (!burstActive || !pendingBurstRef.current || !hostRef.current) return
    const queued = pendingBurstRef.current
    pendingBurstRef.current = null
    const pt = projectPoint(queued.x, queued.y)
    if (pt) {
      hostRef.current.playPrefab(queued.prefabId, {
        origin: pt,
        scale: Math.max(0.3, Math.min(3, cameraRef.current?.view?.scale ?? (zoomRef.current || 1))),
        intensity: queued.intensity
      })
    }
  }, [burstActive])

  // Keep `looping` stable across zoom ticks so wheel-zooming never tears down or re-syncs Pixi emitters.
  const looping = useMemo<VfxLoopingSpec[]>(
    () =>
      emitters.map((em) => ({
        key: em.key,
        prefabId: em.prefabId,
        scale: em.scale * Math.max(0.35, Math.min(2.5, zoomRef.current || 1)),
        intensity: em.intensity,
        ownerId: em.objectId,
        anchor: () => projectPoint(em.x, em.y)
      })),
    [emitters]
  )

  if (emitters.length === 0 && !burstActive) return null

  return (
    <div ref={wrapRef} className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
      <PixiVfxHost ref={hostRef} looping={looping} maxParticles={1800} />
    </div>
  )
}
