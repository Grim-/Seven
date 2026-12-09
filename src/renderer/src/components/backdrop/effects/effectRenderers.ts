import type { ReactNode } from 'react'
import { effectParam, type VisualEffectDef, type VisualEffectInstance } from '@shared/visualEffects'

/** What every lens or impact renderer gets: the effect, its instance, and its resolved numbers. */
export interface EffectRenderCtx {
  def: VisualEffectDef
  intensity: number
  /** The effect's theme color as a CSS `var(...)`. */
  color: string
  /** A tunable from the def's `params`, clamped; its default when the instance does not set it. */
  param: (key: string) => number
}

export type LensRenderer = (ctx: EffectRenderCtx) => ReactNode

export interface ImpactRenderCtx extends EffectRenderCtx {
  /** Element shaken / punched by camera-style impacts. */
  target: HTMLElement | null
  /** Full-screen overlay for flashes and color hits. */
  overlay: HTMLElement | null
  durationMs: number
}

export type ImpactRunner = (ctx: ImpactRenderCtx) => Animation[]

const lensRenderers = new Map<string, LensRenderer>()
const impactRunners = new Map<string, ImpactRunner>()

export function registerLensRenderer(key: string, render: LensRenderer): void {
  lensRenderers.set(key, render)
}

export function registerImpactRunner(key: string, run: ImpactRunner): void {
  impactRunners.set(key, run)
}

export function lensRenderer(key: string | undefined): LensRenderer | null {
  return key ? (lensRenderers.get(key) ?? null) : null
}

export function impactRunner(key: string | undefined): ImpactRunner | null {
  return key ? (impactRunners.get(key) ?? null) : null
}

export function effectRenderCtx(def: VisualEffectDef, inst: VisualEffectInstance): EffectRenderCtx {
  return {
    def,
    intensity: inst.intensity ?? def.defaultIntensity,
    color: `var(${def.swatchVar})`,
    param: (key) => effectParam(def, inst, key)
  }
}

/** `color-mix` of a theme color at `pct`% over transparent. */
export function mix(color: string, pct: number): string {
  return `color-mix(in srgb, ${color} ${Math.round(Math.max(0, Math.min(100, pct)))}%, transparent)`
}
