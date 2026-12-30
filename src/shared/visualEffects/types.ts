import type { ZoneMoodPreset } from '../game/components/zone/ZoneAtmosphere'
import { visualEffectSourceOf } from './sources'

export type VisualEffectGroup = 'atmosphere' | 'lighting' | 'lens' | 'impact'
export type VisualEffectMode = 'continuous' | 'oneshot'

/** One tunable number an effect exposes beyond intensity / duration / delay. Editors draw it from this schema. */
export interface VisualEffectParamDef {
  key: string
  label: string
  min: number
  max: number
  step: number
  default: number
  unit?: string
  description?: string
}

export interface VisualEffectDef {
  id: string
  label: string
  group: VisualEffectGroup
  mode: VisualEffectMode
  description: string
  /** Lucide icon name shown on the effect's tile and rows. */
  icon: string
  defaultIntensity: number
  defaultDurationMs?: number
  /** Open VFX Prefab ID rendered by PixiVfxHost. */
  vfxPrefabId?: string
  /** Maps to Seven's ZoneMoodPreset for MoodGlow lighting washes. */
  moodPreset?: Exclude<ZoneMoodPreset, 'none'>
  /**
   * Key of the registered lens or impact renderer that draws this effect. Several effects can share one
   * renderer and differ only in their swatch and parameter defaults (e.g. every edge glow, every flash).
   */
  renderer?: string
  /** Effect-specific tunables, drawn by every effects editor and read by the renderer through `effectParam`. */
  params?: readonly VisualEffectParamDef[]
  /** CSS theme variable used for the swatch, and as the effect's color by renderers that tint (e.g. '--color-accent'). */
  swatchVar: string
}

export interface VisualEffectInstance {
  id: string
  intensity?: number
  durationMs?: number
  delayMs?: number
  /** Values for the def's `params`, by key. Missing keys use the param's default. */
  params?: Record<string, number>
}

export interface VisualEffectGroupInfo {
  id: VisualEffectGroup
  label: string
  description: string
  icon: string
}

export const VISUAL_EFFECT_GROUPS: readonly VisualEffectGroupInfo[] = [
  { id: 'atmosphere', label: 'Atmosphere', description: 'Continuous weather and drifting environmental particles.', icon: 'CloudRain' },
  { id: 'lighting', label: 'Lighting', description: 'Ambient mood color washes layered behind foreground UI.', icon: 'Sun' },
  { id: 'lens', label: 'Lens', description: 'Cinematic framing, color grading, and edge treatments.', icon: 'Aperture' },
  { id: 'impact', label: 'Impact', description: 'One-shot dramatic cues triggered on entry, beat, or event.', icon: 'Zap' }
]

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))

const MAX_PARAMS = 16

function cleanParams(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, number> = {}
  let n = 0
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (n >= MAX_PARAMS) break
    if (!/^[a-z][a-zA-Z0-9_]{0,31}$/.test(key)) continue
    if (typeof val !== 'number' || !Number.isFinite(val)) continue
    out[key] = clamp(val, -100000, 100000)
    n++
  }
  return n ? out : undefined
}

/** Both lists as one: an effect in `over` takes the place of the same one in `base`. */
export function mergedEffects(base: readonly VisualEffectInstance[], over: readonly VisualEffectInstance[]): VisualEffectInstance[] {
  return [...new Map([...base, ...over].map((e) => [e.id, e])).values()]
}

export function cleanVisualEffects(raw: unknown): VisualEffectInstance[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: VisualEffectInstance[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const v = item as Record<string, unknown>
    const rawId = typeof v.id === 'string' ? v.id.trim() : ''
    const id = visualEffectSourceOf(rawId) ? rawId : rawId.toLowerCase()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const intensity =
      typeof v.intensity === 'number' && Number.isFinite(v.intensity) ? clamp(v.intensity, 0.05, 1) : undefined
    const durationMs =
      typeof v.durationMs === 'number' && Number.isFinite(v.durationMs)
        ? Math.round(clamp(v.durationMs, 50, 10000))
        : undefined
    const delayMs =
      typeof v.delayMs === 'number' && Number.isFinite(v.delayMs)
        ? Math.round(clamp(v.delayMs, 0, 10000))
        : undefined
    const params = cleanParams(v.params)
    out.push({
      id,
      ...(intensity !== undefined ? { intensity } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(delayMs !== undefined ? { delayMs } : {}),
      ...(params ? { params } : {})
    })
  }
  return out
}
