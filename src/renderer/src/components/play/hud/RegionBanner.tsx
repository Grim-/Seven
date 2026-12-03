import { useEffect, useRef, useState } from 'react'
import { Flame, ShieldCheck, Skull, Sparkles, Wind } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import type { ResolvedZoneStack } from '@shared/game/zones'
import type { MoodLight } from '@shared/theme'

/**
 * Maps a data-defined `ZoneMoodPreset` into a pure CSS-token `MoodLight`
 * for Seven's `MoodGlow` ambient lighting layer (zero raw hex or rgb values).
 */
export function zoneMoodLight(preset: ZoneMoodPreset | undefined, strength = 0.35): MoodLight | null {
  if (!preset || preset === 'none') return null
  const clamped = Math.max(0, Math.min(1, strength))
  if (clamped <= 0) return null

  const tokenByPreset: Record<Exclude<ZoneMoodPreset, 'none'>, { inner: string; mid: string }> = {
    hearth: { inner: 'var(--color-accent)', mid: 'var(--color-warn)' },
    sanctuary: { inner: 'var(--color-ok)', mid: 'var(--color-accent)' },
    blight: { inner: 'var(--color-ok)', mid: 'var(--color-alert)' },
    frost: { inner: 'var(--color-secondary-ink)', mid: 'var(--color-ink)' },
    crimson: { inner: 'var(--color-alert)', mid: 'var(--color-warn)' },
    arcane: { inner: 'var(--color-secondary-ink)', mid: 'var(--color-accent)' },
    dusk: { inner: 'var(--color-warn)', mid: 'var(--color-secondary-ink)' },
    storm: { inner: 'var(--color-secondary-ink)', mid: 'var(--color-line)' }
  }

  const pair = tokenByPreset[preset]
  return {
    strength: clamped,
    stops: [
      { color: `color-mix(in srgb, ${pair.inner} 36%, transparent)`, at: 0 },
      { color: `color-mix(in srgb, ${pair.mid} 18%, transparent)`, at: 48 },
      { color: 'transparent', at: 100 }
    ]
  }
}

interface ArrivalBannerState {
  key: string
  title: string
  subtitle: string | null
  safe: boolean
  hazardous: boolean
  cleansing: boolean
  slowTerrain: boolean
  weather: string | null
}

/**
 * Frameless cinematic top-center Region Arrival Banner (zero box, zero SaaS card).
 * Glides smoothly onto the Play stage when the player crosses into a new Voronoi Region
 * and fades gently away after a few seconds so the map & artwork always dominate.
 */
export function RegionBanner({ stack }: { stack: ResolvedZoneStack }) {
  const [shown, setShown] = useState<ArrivalBannerState | null>(null)
  const [visible, setVisible] = useState(false)
  const lastRegionRef = useRef<string | null>(null)
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const key = stack.regionKey
    if (!key || !stack.regionName) return
    if (lastRegionRef.current === key) return
    const isInitialLoad = lastRegionRef.current === null
    lastRegionRef.current = key

    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current)
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current)

    const nextBanner: ArrivalBannerState = {
      key,
      title: stack.regionName,
      subtitle: stack.regionSummary,
      safe: Boolean(stack.safety?.safeForRest),
      hazardous: stack.auras.some((a) => a.mode === 'apply'),
      cleansing: stack.auras.some((a) => a.mode === 'cleanse'),
      slowTerrain: Boolean(stack.terrain && stack.terrain.speedMultiplier < 0.95),
      weather: stack.atmosphere?.weather || null
    }
    setShown(nextBanner)
    setVisible(true)

    const holdMs = isInitialLoad ? 3200 : 4200
    fadeTimerRef.current = setTimeout(() => setVisible(false), holdMs)
    clearTimerRef.current = setTimeout(() => setShown(null), holdMs + 700)

    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current)
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current)
    }
  }, [
    stack.regionKey,
    stack.regionName,
    stack.regionSummary,
    stack.safety?.safeForRest,
    stack.auras,
    stack.terrain?.speedMultiplier,
    stack.atmosphere?.weather
  ])

  if (!shown) return null

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-14 z-20 flex flex-col items-center px-6 text-center select-none transition-all duration-700 ease-out"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0px)' : 'translateY(-10px)'
      }}
    >
      <div
        className="flex flex-col items-center gap-1"
        style={{ textShadow: '0 2px 14px color-mix(in srgb, var(--color-canvas) 95%, transparent), 0 1px 3px color-mix(in srgb, var(--color-canvas) 90%, transparent)' }}
      >
        <div className="flex items-center gap-3">
          <span className="h-px w-12 bg-gradient-to-r from-transparent via-accent/70 to-accent" />
          <h2 className="font-display text-[22px] font-bold tracking-[0.06em] text-ink">
            {shown.title}
          </h2>
          <span className="h-px w-12 bg-gradient-to-l from-transparent via-accent/70 to-accent" />
        </div>

        {shown.subtitle && (
          <p className="max-w-lg font-serif text-[13px] italic leading-snug text-ink/85">
            {shown.subtitle}
          </p>
        )}

        {(shown.safe || shown.hazardous || shown.cleansing || shown.slowTerrain || shown.weather) && (
          <div className="mt-0.5 flex items-center gap-3 text-[11px] font-medium text-dim">
            {shown.safe && (
              <span className="inline-flex items-center gap-1 text-ok">
                <ShieldCheck className="h-3.5 w-3.5" />
                Safe Haven
              </span>
            )}
            {shown.cleansing && (
              <span className="inline-flex items-center gap-1 text-ok">
                <Sparkles className="h-3.5 w-3.5" />
                Hallowed Ground
              </span>
            )}
            {shown.hazardous && (
              <span className="inline-flex items-center gap-1 text-alert">
                <Skull className="h-3.5 w-3.5" />
                Hazardous Aura
              </span>
            )}
            {shown.slowTerrain && (
              <span className="inline-flex items-center gap-1 text-warn">
                <Flame className="h-3.5 w-3.5" />
                Difficult Terrain
              </span>
            )}
            {shown.weather && (
              <span className="inline-flex items-center gap-1 text-secondary-ink capitalize">
                <Wind className="h-3.5 w-3.5" />
                {shown.weather}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
