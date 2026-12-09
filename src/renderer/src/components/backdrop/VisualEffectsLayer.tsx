import { Fragment, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import type { StageProp } from '@shared/game/storyboards'
import { resolveActiveEffects, visualEffectDef, type VisualEffectDef, type VisualEffectInstance } from '@shared/visualEffects'
import { cn } from '../../lib/cn'
import { effectRenderCtx, impactRunner, lensRenderer } from './effects'
import { LightRigGlowById } from './lightRigs/LightRigGlow'
import { StagePropsLayer } from '../play/storyboard/StagePropsLayer'
import { ParticleEffectHost } from './ParticleEffectHost'
import { effectSourceViewOf } from './effectSources'
import './sources/all'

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
  /** Z-index class for the Lighting pass (ambient light washes). Pass `null` to omit this pass. */
  lightingZ?: string | null
  /** Z-index class for the Atmosphere & Lens pass (particles + lens treatments). Pass `null` to omit. */
  atmosphereZ?: string | null
  /** Optional separate Z-index class for lens treatments (letterbox, vignette…). When omitted, lenses render in the Atmosphere pass. */
  lensZ?: string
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
 *   1. Lighting pass (`lightingZ`) — ambient light washes (built-in and saved lights, editable in the picker)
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
  lensZ,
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

  const { lighting, sourcedLights, particles, lenses, impacts } = useMemo(() => {
    const l: { id: string; intensity: number }[] = []
    const sl: { id: string; node: ReactNode }[] = []
    const p: VisualEffectInstance[] = []
    const ln: { def: VisualEffectDef; inst: VisualEffectInstance }[] = []
    const imp: VisualEffectInstance[] = []
    for (const inst of resolved) {
      const sourced = effectSourceViewOf(inst.id)
      if (sourced) {
        const intensity = inst.intensity ?? sourced.view.defaultIntensity?.(sourced.key) ?? 1
        if (sourced.view.renderLight) sl.push({ id: inst.id, node: sourced.view.renderLight(sourced.key, intensity) })
        else p.push({ ...inst, intensity })
        continue
      }
      const def = visualEffectDef(inst.id)
      if (!def) continue
      const intensity = inst.intensity ?? def.defaultIntensity
      if (def.moodPreset) l.push({ id: def.id, intensity })
      if (def.vfxPrefabId) p.push({ ...inst, intensity })
      if (def.group === 'lens' && lensRenderer(def.renderer)) ln.push({ def, inst: { ...inst, intensity } })
      if (def.group === 'impact' && impactRunner(def.renderer)) imp.push({ ...inst, intensity })
    }
    return { lighting: l, sourcedLights: sl, particles: p, lenses: ln, impacts: imp }
  }, [resolved])

  const runImpact = (inst: VisualEffectInstance) => {
    const def = visualEffectDef(inst.id)
    if (!def) return
    const runner = impactRunner(def.renderer)
    if (!runner) return
    const durationMs = inst.durationMs ?? def.defaultDurationMs ?? 420
    const delayMs = inst.delayMs ?? 0

    const fire = () => {
      const anims = runner({
        ...effectRenderCtx(def, inst),
        target: targetRef?.current ?? null,
        overlay: impactOverlayRef.current,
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
  const impactSignature = impacts
    .map((i) => `${i.id}:${i.intensity ?? ''}:${i.durationMs ?? ''}:${i.delayMs ?? ''}:${JSON.stringify(i.params ?? {})}`)
    .join('|')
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

  const lensNodes = lenses.map(({ def, inst }) => (
    <div key={def.id} className="pointer-events-none absolute inset-0">
      {lensRenderer(def.renderer)?.(effectRenderCtx(def, inst))}
    </div>
  ))

  return (
    <>
      {/* Pass 1: Lighting (ambient light washes behind foreground UI) */}
      {lightingZ !== null && lighting.length + sourcedLights.length > 0 && (
        <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', lightingZ)}>
          {lighting.map((item) => (
            <LightRigGlowById key={item.id} id={item.id} intensity={item.intensity} />
          ))}
          {sourcedLights.map((item) => (
            <Fragment key={item.id}>{item.node}</Fragment>
          ))}
        </div>
      )}

      {/* Pass 2: Atmosphere particles + Continuous Lens treatments */}
      {atmosphereZ !== null && (particles.length > 0 || (!lensZ && lenses.length > 0)) && (
        <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', atmosphereZ)}>
          {particles.length > 0 && <ParticleEffectHost effects={particles} />}
          {!lensZ && lensNodes}
        </div>
      )}

      {/* Pass 2A: Lens treatments in their own band (e.g. under a storyboard dialogue plaque) */}
      {atmosphereZ !== null && lensZ && lenses.length > 0 && (
        <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', lensZ)}>{lensNodes}</div>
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
