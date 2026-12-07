import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import type { StageProp } from '@shared/game/storyboards'
import {
  resolveActiveEffects,
  visualEffectDef,
  type VisualEffectInstance,
  type VisualImpactKind,
  type VisualLensKind
} from '@shared/visualEffects'
import { cn } from '../../lib/cn'
import { MoodGlow } from '../shell/MoodGlow'
import { zoneMoodLight } from '../play/hud/RegionBanner'
import { StagePropsLayer } from '../play/storyboard/StagePropsLayer'
import { ParticleEffectHost } from './ParticleEffectHost'

// ── Lightweight one-shot impact bus ──

interface BusEvent {
  effect: VisualEffectInstance
  scope?: string
}

type BusListener = (event: BusEvent) => void
const busListeners = new Set<BusListener>()

/**
 * Imperatively fire a one-shot visual impact effect (e.g. `shake_heavy`, `flash_red`,
 * `lightning`, `zoom_punch`, `chromatic_hit`) on any mounted `VisualEffectsLayer`.
 */
export function triggerStageEffect(
  effect: VisualEffectInstance | string,
  scope?: string
): void {
  const inst: VisualEffectInstance = typeof effect === 'string' ? { id: effect } : effect
  for (const listener of busListeners) {
    listener({ effect: inst, scope })
  }
}

export function useVisualEffectBus(
  handler: (effect: VisualEffectInstance) => void,
  options?: { scope?: string; enabled?: boolean }
): void {
  const handlerRef = useRef(handler)
  handlerRef.current = handler
  const scope = options?.scope
  const enabled = options?.enabled ?? true

  useEffect(() => {
    if (!enabled) return
    const listener: BusListener = (ev) => {
      if (scope && ev.scope && ev.scope !== scope) return
      handlerRef.current(ev.effect)
    }
    busListeners.add(listener)
    return () => {
      busListeners.delete(listener)
    }
  }, [scope, enabled])
}

// ── Lens treatment renderers (pure semantic tokens, zero switch/if chains) ──

type LensRenderer = (intensity: number) => ReactNode

const LENS_RENDERERS: Record<VisualLensKind, LensRenderer> = {
  vignette: (intensity) => {
    const pct = Math.round(52 + intensity * 42)
    return (
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 92% 90% at 50% 48%, transparent 36%, color-mix(in srgb, var(--color-bg) ${pct}%, transparent) 100%)`
        }}
      />
    )
  },
  noir: (intensity) => {
    const style: CSSProperties = {
      backdropFilter: `grayscale(${(intensity * 100).toFixed(0)}%) contrast(${(100 + intensity * 26).toFixed(0)}%)`,
      WebkitBackdropFilter: `grayscale(${(intensity * 100).toFixed(0)}%) contrast(${(100 + intensity * 26).toFixed(0)}%)`
    }
    return <div className="pointer-events-none absolute inset-0" style={style} />
  },
  sepia: (intensity) => {
    const style: CSSProperties = {
      backdropFilter: `sepia(${(intensity * 92).toFixed(0)}%) saturate(${(100 - intensity * 18).toFixed(0)}%)`,
      WebkitBackdropFilter: `sepia(${(intensity * 92).toFixed(0)}%) saturate(${(100 - intensity * 18).toFixed(0)}%)`,
      background: `color-mix(in srgb, var(--color-tint-amber) ${Math.round(intensity * 14)}%, transparent)`
    }
    return <div className="pointer-events-none absolute inset-0" style={style} />
  },
  dream_blur: (intensity) => {
    const px = (intensity * 5.5).toFixed(1)
    const style: CSSProperties = {
      backdropFilter: `blur(${px}px)`,
      WebkitBackdropFilter: `blur(${px}px)`,
      maskImage: 'radial-gradient(ellipse 72% 70% at 50% 48%, transparent 38%, black 100%)',
      WebkitMaskImage: 'radial-gradient(ellipse 72% 70% at 50% 48%, transparent 38%, black 100%)',
      background: `radial-gradient(ellipse 80% 80% at 50% 50%, color-mix(in srgb, var(--color-accent) ${Math.round(intensity * 12)}%, transparent), transparent 72%)`
    }
    return <div className="pointer-events-none absolute inset-0" style={style} />
  },
  letterbox: (intensity) => {
    const barPct = `${(5 + intensity * 5.5).toFixed(1)}%`
    return (
      <>
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-bg" style={{ height: barPct }} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-bg" style={{ height: barPct }} />
      </>
    )
  },
  frost_edge: (intensity) => {
    const pct = Math.round(intensity * 36)
    return (
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 84% 82% at 50% 50%, transparent 52%, color-mix(in srgb, var(--color-tint-cyan) ${pct}%, transparent) 100%)`,
          boxShadow: `inset 0 0 ${Math.round(28 + intensity * 44)}px color-mix(in srgb, var(--color-ink) ${Math.round(intensity * 20)}%, transparent)`
        }}
      />
    )
  },
  crimson_edge: (intensity) => {
    const pct = Math.round(intensity * 42)
    return (
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 84% 82% at 50% 50%, transparent 50%, color-mix(in srgb, var(--color-alert) ${pct}%, transparent) 100%)`
        }}
      />
    )
  }
}

// ── One-shot impact runners (Web Animations API, pure semantic tokens) ──

interface ImpactCtx {
  target: HTMLElement | null
  overlay: HTMLElement | null
  intensity: number
  durationMs: number
}

type ImpactRunner = (ctx: ImpactCtx) => Animation[]

const IMPACT_RUNNERS: Record<VisualImpactKind, ImpactRunner> = {
  shake_light: ({ target, intensity, durationMs }) => {
    if (!target) return []
    const px = Math.max(2, Math.round(5 * intensity))
    const anim = target.animate(
      [
        { transform: 'translate3d(0, 0, 0)' },
        { transform: `translate3d(${-px}px, ${Math.round(px * 0.5)}px, 0)` },
        { transform: `translate3d(${px}px, ${-Math.round(px * 0.5)}px, 0)` },
        { transform: `translate3d(${-Math.round(px * 0.6)}px, 0, 0)` },
        { transform: `translate3d(${Math.round(px * 0.4)}px, 0, 0)` },
        { transform: 'translate3d(0, 0, 0)' }
      ],
      { duration: durationMs, easing: 'ease-out' }
    )
    return [anim]
  },
  shake_heavy: ({ target, intensity, durationMs }) => {
    if (!target) return []
    const px = Math.max(5, Math.round(13 * intensity))
    const deg = (1.4 * intensity).toFixed(2)
    const anim = target.animate(
      [
        { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
        { transform: `translate3d(${-px}px, ${px * 0.6}px, 0) rotate(-${deg}deg)` },
        { transform: `translate3d(${px}px, ${-px * 0.7}px, 0) rotate(${deg}deg)` },
        { transform: `translate3d(${-px * 0.8}px, ${-px * 0.4}px, 0) rotate(-${deg}deg)` },
        { transform: `translate3d(${px * 0.7}px, ${px * 0.5}px, 0) rotate(${deg}deg)` },
        { transform: `translate3d(${-px * 0.4}px, ${px * 0.2}px, 0) rotate(0deg)` },
        { transform: 'translate3d(0, 0, 0) rotate(0deg)' }
      ],
      { duration: durationMs, easing: 'ease-out' }
    )
    return [anim]
  },
  zoom_punch: ({ target, intensity, durationMs }) => {
    if (!target) return []
    const scale = (1 + 0.09 * intensity).toFixed(3)
    const anim = target.animate(
      [
        { transform: 'scale(1)' },
        { transform: `scale(${scale})`, offset: 0.24 },
        { transform: 'scale(1)' }
      ],
      { duration: durationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    )
    return [anim]
  },
  flash_white: ({ overlay, intensity, durationMs }) => {
    if (!overlay) return []
    overlay.style.background = 'var(--color-ink)'
    const peak = Math.min(0.85, 0.28 + intensity * 0.52)
    const anim = overlay.animate(
      [{ opacity: 0 }, { opacity: peak, offset: 0.14 }, { opacity: 0 }],
      { duration: durationMs, easing: 'ease-out', fill: 'both' }
    )
    return [anim]
  },
  flash_red: ({ overlay, intensity, durationMs }) => {
    if (!overlay) return []
    overlay.style.background =
      'radial-gradient(ellipse 95% 95% at 50% 50%, color-mix(in srgb, var(--color-alert) 55%, transparent), var(--color-alert) 100%)'
    const peak = Math.min(0.82, 0.26 + intensity * 0.48)
    const anim = overlay.animate(
      [{ opacity: 0 }, { opacity: peak, offset: 0.16 }, { opacity: 0 }],
      { duration: durationMs, easing: 'ease-out', fill: 'both' }
    )
    return [anim]
  },
  lightning: ({ overlay, intensity, durationMs }) => {
    if (!overlay) return []
    overlay.style.background =
      'radial-gradient(ellipse 100% 90% at 50% 15%, var(--color-ink), color-mix(in srgb, var(--color-tint-cyan) 72%, transparent) 100%)'
    const peak = Math.min(0.88, 0.32 + intensity * 0.5)
    const anim = overlay.animate(
      [
        { opacity: 0 },
        { opacity: peak, offset: 0.08 },
        { opacity: peak * 0.18, offset: 0.22 },
        { opacity: peak * 0.92, offset: 0.34 },
        { opacity: 0, offset: 1 }
      ],
      { duration: durationMs, easing: 'ease-out', fill: 'both' }
    )
    return [anim]
  },
  chromatic_hit: ({ target, overlay, intensity, durationMs }) => {
    const out: Animation[] = []
    if (overlay) {
      overlay.style.background =
        'linear-gradient(90deg, color-mix(in srgb, var(--color-alert) 55%, transparent) 0%, transparent 24%, transparent 76%, color-mix(in srgb, var(--color-tint-cyan) 55%, transparent) 100%)'
      const peak = Math.min(0.88, 0.35 + intensity * 0.5)
      out.push(
        overlay.animate(
          [{ opacity: 0 }, { opacity: peak, offset: 0.18 }, { opacity: 0 }],
          { duration: durationMs, easing: 'ease-out', fill: 'both' }
        )
      )
    }
    if (target) {
      const px = Math.max(3, Math.round(7 * intensity))
      out.push(
        target.animate(
          [
            { transform: 'translate3d(0, 0, 0)' },
            { transform: `translate3d(${-px}px, 0, 0)` },
            { transform: `translate3d(${px}px, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: Math.round(durationMs * 0.75), easing: 'ease-out' }
        )
      )
    }
    return out
  }
}

export interface VisualEffectsLayerProps {
  /** Stackable visual effects (atmosphere, lighting, lens, impact FX). */
  effects?: readonly VisualEffectInstance[] | null
  /** Optional legacy weather ID merged seamlessly into the stack. */
  weather?: string | null
  /** Optional legacy mood preset merged seamlessly into the stack. */
  moodPreset?: string | null
  /** Optional legacy mood strength (0..1). */
  moodStrength?: number
  /** Optional legacy letterbox flag merged seamlessly into the stack. */
  letterbox?: boolean
  /** Z-index class for the Lighting pass (MoodGlow washes). Pass `null` to omit this pass. */
  lightingZ?: string | null
  /** Z-index class for the Atmosphere & Lens pass (particles + lens treatments). Pass `null` to omit. */
  atmosphereZ?: string | null
  /** Z-index class for the one-shot Impact FX pass. Pass `null` to omit. */
  impactZ?: string | null
  /** Container ref shaken/punched by camera-transform impacts (`shake_*`, `zoom_punch`, `chromatic_hit`). */
  targetRef?: RefObject<HTMLElement | null>
  /** Changing this key triggers any one-shot impact effects present in `effects`. */
  triggerKey?: string | number
  /** Optional scope filter when listening to imperative `triggerStageEffect()` events. */
  busScope?: string
  /** Set false on isolated preview cards so global stage impacts do not fire inside thumbnails. */
  listenBus?: boolean
  /** Optional free-placed Stage Props (images, signposts, gags, clickable hotspots) rendered over any backdrop/chat stage. */
  stageProps?: readonly StageProp[] | null
  /** Live flags/vars for prop gating & `{{var}}` interpolation. */
  propFlags?: Record<string, string | number | boolean>
  /** Click callback for interactive Stage Props on this stage/backdrop. */
  onInteractProp?: (prop: StageProp) => void
}

/**
 * Shared App-Wide Multi-Effect Visual Stack Renderer (Chat View, Play View, and Storyboards).
 *
 * Splits output into three explicit, `pointer-events-none` z-band passes directly inside
 * the host container — NEVER trapping effects inside an `isolate` / `z-0` backdrop:
 *   1. Lighting pass (`lightingZ`) — MoodGlow color washes
 *   2. Atmosphere & Lens pass (`atmosphereZ`) — ParticleEffectHost + lens treatments
 *   3. Impact pass (`impactZ`) — one-shot flashes, lightning, shockwaves, and container shakes
 */
export function VisualEffectsLayer({
  effects,
  weather,
  moodPreset,
  moodStrength,
  letterbox,
  lightingZ = 'z-[1]',
  atmosphereZ = 'z-[15]',
  impactZ = 'z-[45]',
  targetRef,
  triggerKey,
  busScope,
  listenBus = true,
  stageProps = null,
  propFlags,
  onInteractProp
}: VisualEffectsLayerProps) {
  const impactOverlayRef = useRef<HTMLDivElement>(null)
  const activeAnimsRef = useRef<Animation[]>([])
  const pendingTimersRef = useRef<number[]>([])

  const resolved = useMemo(
    () =>
      resolveActiveEffects({
        weather,
        moodPreset,
        moodStrength,
        letterbox,
        effects
      }),
    [weather, moodPreset, moodStrength, letterbox, effects]
  )

  const { lighting, particles, lenses, impacts } = useMemo(() => {
    const l: { id: string; preset: NonNullable<ReturnType<typeof visualEffectDef>>['moodPreset']; intensity: number }[] = []
    const p: VisualEffectInstance[] = []
    const ln: { id: string; kind: VisualLensKind; intensity: number }[] = []
    const imp: VisualEffectInstance[] = []
    for (const inst of resolved) {
      if (inst.id.startsWith('vfx:')) {
        p.push({ ...inst, intensity: inst.intensity ?? 1 })
        continue
      }
      const def = visualEffectDef(inst.id)
      if (!def) continue
      const intensity = inst.intensity ?? def.defaultIntensity
      if (def.moodPreset) l.push({ id: def.id, preset: def.moodPreset, intensity })
      if (def.vfxPrefabId) p.push({ ...inst, intensity })
      if (def.lensKind) ln.push({ id: def.id, kind: def.lensKind, intensity })
      if (def.impactKind) imp.push({ ...inst, intensity })
    }
    return { lighting: l, particles: p, lenses: ln, impacts: imp }
  }, [resolved])

  const runImpact = (inst: VisualEffectInstance) => {
    const def = visualEffectDef(inst.id)
    if (!def?.impactKind) return
    const runner = IMPACT_RUNNERS[def.impactKind]
    if (!runner) return
    const intensity = inst.intensity ?? def.defaultIntensity
    const durationMs = inst.durationMs ?? def.defaultDurationMs ?? 420
    const delayMs = inst.delayMs ?? 0

    const fire = () => {
      const anims = runner({
        target: targetRef?.current ?? null,
        overlay: impactOverlayRef.current,
        intensity,
        durationMs
      })
      activeAnimsRef.current.push(...anims)
    }

    if (delayMs > 0) {
      const timer = window.setTimeout(fire, delayMs)
      pendingTimersRef.current.push(timer)
    } else {
      fire()
    }
  }

  // Trigger one-shot impacts declared on the current stage/beat when triggerKey or impact IDs change.
  const impactSignature = impacts.map((i) => `${i.id}:${i.intensity ?? ''}:${i.durationMs ?? ''}:${i.delayMs ?? ''}`).join('|')
  useEffect(() => {
    if (!impacts.length || impactZ === null) return
    for (const imp of impacts) runImpact(imp)
    return () => {
      for (const timer of pendingTimersRef.current) window.clearTimeout(timer)
      pendingTimersRef.current = []
      for (const anim of activeAnimsRef.current) anim.cancel()
      activeAnimsRef.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerKey, impactSignature, impactZ])

  // Subscribe to imperative one-shot bus events.
  useVisualEffectBus(runImpact, { scope: busScope, enabled: listenBus && impactZ !== null })

  return (
    <>
      {/* Pass 1: Lighting (MoodGlow washes behind foreground UI) */}
      {lightingZ !== null && lighting.length > 0 && (
        <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', lightingZ)}>
          {lighting.map((item) => {
            const light = zoneMoodLight(item.preset, item.intensity)
            return light ? <MoodGlow key={item.id} light={light} /> : null
          })}
        </div>
      )}

      {/* Pass 2: Atmosphere particles + Continuous Lens treatments */}
      {atmosphereZ !== null && (particles.length > 0 || lenses.length > 0) && (
        <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', atmosphereZ)}>
          {particles.length > 0 && <ParticleEffectHost effects={particles} />}
          {lenses.map((lens) => (
            <div key={lens.id} className="pointer-events-none absolute inset-0">
              {LENS_RENDERERS[lens.kind](lens.intensity)}
            </div>
          ))}
        </div>
      )}

      {/* Pass 2B: Free-Placed Stage Props (Chat / Backdrop / Stage universal props) */}
      {atmosphereZ !== null && stageProps && stageProps.length > 0 && (
        <>
          <StagePropsLayer props={stageProps} zBand="behind_cast" triggerKey={triggerKey} flags={propFlags} onInteract={onInteractProp} className="z-[6]" />
          <StagePropsLayer props={stageProps} zBand="over_cast" triggerKey={triggerKey} flags={propFlags} onInteract={onInteractProp} className="z-[11]" />
          <StagePropsLayer props={stageProps} zBand="over_ui" triggerKey={triggerKey} flags={propFlags} onInteract={onInteractProp} className="z-[14]" />
        </>
      )}

      {/* Pass 3: One-shot Impact overlay (always mounted lightly so imperative bus hits work immediately) */}
      {impactZ !== null && (
        <div
          ref={impactOverlayRef}
          aria-hidden
          className={cn('pointer-events-none absolute inset-0 opacity-0', impactZ)}
        />
      )}
    </>
  )
}
