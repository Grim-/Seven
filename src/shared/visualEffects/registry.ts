import type { ZoneMoodPreset } from '../game/components/zone/ZoneAtmosphere'
import { resolveWeatherDef } from '../game/weather'
import { visualEffectSourceOf } from './sources'
import type { VisualEffectDef, VisualEffectGroup, VisualEffectInstance } from './types'

const defs = new Map<string, VisualEffectDef>()

export function registerVisualEffect(def: VisualEffectDef): void {
  defs.set(def.id, def)
}

export function visualEffectDef(id: string | null | undefined): VisualEffectDef | null {
  if (!id) return null
  return defs.get(id.trim().toLowerCase()) ?? null
}

export function visualEffectDefs(): VisualEffectDef[] {
  return [...defs.values()]
}

export function visualEffectsByGroup(group: VisualEffectGroup): VisualEffectDef[] {
  return [...defs.values()].filter((d) => d.group === group)
}

/** Which group an effect instance belongs to; library-store effects (`vfx:`, `light:`) take their source's group. */
export function visualEffectGroupOf(id: string): VisualEffectGroup | null {
  const sourced = visualEffectSourceOf(id)
  if (sourced) return sourced.source.group
  return visualEffectDef(id)?.group ?? null
}

/** An effect parameter's value on an instance, clamped to the def's range, else its default. */
export function effectParam(def: VisualEffectDef, inst: VisualEffectInstance | null | undefined, key: string): number {
  const spec = def.params?.find((p) => p.key === key)
  if (!spec) return 0
  const raw = inst?.params?.[key]
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return spec.default
  return Math.max(spec.min, Math.min(spec.max, raw))
}

const MOOD_PRESET_TO_EFFECT_ID: Record<Exclude<ZoneMoodPreset, 'none'>, string> = {
  hearth: 'mood_hearth',
  sanctuary: 'mood_sanctuary',
  blight: 'mood_blight',
  frost: 'mood_frost',
  crimson: 'mood_crimson',
  arcane: 'mood_arcane',
  dusk: 'mood_dusk',
  storm: 'mood_storm'
}

export function moodPresetToEffectId(preset: string | null | undefined): string | null {
  if (!preset || preset === 'none') return null
  const key = preset.trim().toLowerCase() as Exclude<ZoneMoodPreset, 'none'>
  return MOOD_PRESET_TO_EFFECT_ID[key] ?? null
}

/**
 * Merges legacy single-field `weather`, `moodPreset`/`moodStrength`, and `letterbox`
 * seamlessly with the modern stackable `effects[]` array, deduplicating by effect ID
 * so nothing ever double-renders while preserving full backwards compatibility.
 */
export function resolveActiveEffects(input: {
  weather?: string | null
  moodPreset?: string | null
  moodStrength?: number
  letterbox?: boolean
  effects?: readonly VisualEffectInstance[] | null
}): VisualEffectInstance[] {
  const byId = new Map<string, VisualEffectInstance>()

  const rawWeather = typeof input.weather === 'string' ? input.weather.trim() : ''
  const weatherDef = rawWeather && !rawWeather.startsWith('vfx:') ? resolveWeatherDef(rawWeather) : null
  if (rawWeather.startsWith('vfx:') && rawWeather.length > 4) {
    byId.set(rawWeather, { id: rawWeather, intensity: 1 })
  } else if (weatherDef && weatherDef.vfxPrefabId && defs.has(weatherDef.id)) {
    byId.set(weatherDef.id, { id: weatherDef.id, intensity: weatherDef.intensity })
  }

  const effectiveMood =
    input.moodPreset && input.moodPreset !== 'none' ? input.moodPreset : weatherDef?.moodPreset
  const moodId = moodPresetToEffectId(effectiveMood)
  if (moodId && defs.has(moodId)) {
    const strength =
      input.moodStrength ??
      (input.moodPreset && input.moodPreset !== 'none' ? 0.35 : (weatherDef?.moodStrength ?? 0.35))
    byId.set(moodId, { id: moodId, intensity: Math.max(0.05, Math.min(1, strength)) })
  }

  if (input.letterbox && defs.has('letterbox')) {
    byId.set('letterbox', { id: 'letterbox', intensity: 0.75 })
  }

  if (input.effects) {
    for (const inst of input.effects) {
      if (visualEffectSourceOf(inst.id)) {
        byId.set(inst.id, {
          id: inst.id,
          intensity: inst.intensity ?? 1,
          ...(inst.durationMs !== undefined ? { durationMs: inst.durationMs } : {}),
          ...(inst.delayMs !== undefined ? { delayMs: inst.delayMs } : {}),
          ...(inst.params ? { params: inst.params } : {})
        })
        continue
      }
      const def = visualEffectDef(inst.id)
      if (!def) continue
      byId.set(def.id, {
        id: def.id,
        intensity: inst.intensity ?? def.defaultIntensity,
        ...(inst.durationMs !== undefined ? { durationMs: inst.durationMs } : {}),
        ...(inst.delayMs !== undefined ? { delayMs: inst.delayMs } : {}),
        ...(inst.params ? { params: inst.params } : {})
      })
    }
  }

  return [...byId.values()]
}
