import type { ZoneMoodPreset } from '../game/components/zone/ZoneAtmosphere'

export type VisualEffectGroup = 'atmosphere' | 'lighting' | 'lens' | 'impact'
export type VisualEffectMode = 'continuous' | 'oneshot'

export type VisualLensKind =
  | 'vignette'
  | 'noir'
  | 'sepia'
  | 'dream_blur'
  | 'letterbox'
  | 'frost_edge'
  | 'crimson_edge'

export type VisualImpactKind =
  | 'shake_light'
  | 'shake_heavy'
  | 'flash_white'
  | 'flash_red'
  | 'lightning'
  | 'zoom_punch'
  | 'chromatic_hit'

export interface VisualEffectDef {
  id: string
  label: string
  group: VisualEffectGroup
  mode: VisualEffectMode
  description: string
  defaultIntensity: number
  defaultDurationMs?: number
  /** Open VFX Prefab ID rendered by PixiVfxHost. */
  vfxPrefabId?: string
  /** Maps to Seven's ZoneMoodPreset for MoodGlow lighting washes. */
  moodPreset?: Exclude<ZoneMoodPreset, 'none'>
  /** Screen/lens visual treatment kind. */
  lensKind?: VisualLensKind
  /** One-shot impact treatment kind. */
  impactKind?: VisualImpactKind
  /** CSS theme variable name used for visual swatches in the picker (e.g. '--color-accent'). */
  swatchVar: string
}

export interface VisualEffectInstance {
  id: string
  intensity?: number
  durationMs?: number
  delayMs?: number
}

export const VISUAL_EFFECT_GROUPS: readonly { id: VisualEffectGroup; label: string; description: string }[] = [
  { id: 'atmosphere', label: 'Atmosphere', description: 'Continuous weather and drifting environmental particles.' },
  { id: 'lighting', label: 'Lighting', description: 'Ambient mood color washes layered behind foreground UI.' },
  { id: 'lens', label: 'Lens', description: 'Cinematic framing, color grading, and edge treatments.' },
  { id: 'impact', label: 'Impact FX', description: 'One-shot dramatic cues triggered on entry, beat, or event.' }
]

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))

export function cleanVisualEffects(raw: unknown): VisualEffectInstance[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: VisualEffectInstance[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const v = item as Record<string, unknown>
    const rawId = typeof v.id === 'string' ? v.id.trim() : ''
    const id = rawId.startsWith('vfx:') ? rawId : rawId.toLowerCase()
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
    out.push({
      id,
      ...(intensity !== undefined ? { intensity } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(delayMs !== undefined ? { delayMs } : {})
    })
  }
  return out
}
