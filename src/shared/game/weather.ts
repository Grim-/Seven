import type { ZoneMoodPreset } from './components/zone/ZoneAtmosphere'
import { cleanVisualEffects, type VisualEffectInstance } from '../visualEffects/types'

export interface WeatherDef {
  id: string
  label: string
  description: string
  /** Open VFX Prefab ID rendered by PixiVfxHost (e.g. 'weather_rain', or any custom prefab). */
  vfxPrefabId?: string
  intensity: number
  moodPreset: ZoneMoodPreset
  moodStrength: number
  /** Optional catalog Buff ID applied while outdoors in this weather. */
  buffId?: string
  /** Optional audio asset ID played as weather ambience. */
  ambientTrack?: string
}

export interface SaveAtmosphereState {
  weather: string
  moodPreset?: ZoneMoodPreset
  moodStrength?: number
  ambientTrack?: string
  effects?: VisualEffectInstance[]
  note?: string
  updatedAt?: number
}

/** Weather maps have of their own: by `mapStateKey`, then by map layer ('' for the map as a whole). Read it with `atmosphereAt`. */
export type MapAtmospheres = Record<string, Record<string, SaveAtmosphereState>>

export const BUILTIN_WEATHER_DEFS: readonly WeatherDef[] = [
  {
    id: 'clear',
    label: 'Clear Skies',
    description: 'Calm, unobstructed air and natural daylight or starlight.',
    intensity: 0,
    moodPreset: 'none',
    moodStrength: 0
  },
  {
    id: 'rain',
    label: 'Steady Rain',
    description: 'Slanted silver rain streaking across rooftops and dirt roads.',
    vfxPrefabId: 'weather_rain',
    intensity: 0.65,
    moodPreset: 'storm',
    moodStrength: 0.25
  },
  {
    id: 'storm',
    label: 'Thunderstorm',
    description: 'Driving rain, gale gusts, and occasional lightning flashes.',
    vfxPrefabId: 'weather_storm',
    intensity: 1,
    moodPreset: 'storm',
    moodStrength: 0.45
  },
  {
    id: 'fog',
    label: 'Creeping Fog',
    description: 'Low drifting banks of pale mist muffling sound and sight.',
    vfxPrefabId: 'weather_fog',
    intensity: 0.7,
    moodPreset: 'frost',
    moodStrength: 0.3
  },
  {
    id: 'snow',
    label: 'Falling Snow',
    description: 'Slow, drifting flakes dusting the ground in pale silence.',
    vfxPrefabId: 'weather_snow',
    intensity: 0.75,
    moodPreset: 'frost',
    moodStrength: 0.35
  },
  {
    id: 'ash',
    label: 'Ember & Ash',
    description: 'Smoldering cinders and pale ash carried on hot winds.',
    vfxPrefabId: 'weather_ash',
    intensity: 0.7,
    moodPreset: 'crimson',
    moodStrength: 0.38
  },
  {
    id: 'petals',
    label: 'Drifting Petals',
    description: 'Blossom petals and golden motes carried on a warm breeze.',
    vfxPrefabId: 'weather_petals',
    intensity: 0.55,
    moodPreset: 'hearth',
    moodStrength: 0.22
  },
  {
    id: 'eclipse',
    label: 'Blood Eclipse',
    description: 'An unnatural dusk casts long crimson shadows across the realm.',
    vfxPrefabId: 'weather_eclipse',
    intensity: 0.85,
    moodPreset: 'crimson',
    moodStrength: 0.52
  }
]

export function resolveWeatherDef(id: string | null | undefined): WeatherDef | null {
  const key = String(id || '').trim().toLowerCase()
  if (!key || key === 'clear' || key === 'none') return null
  return BUILTIN_WEATHER_DEFS.find((w) => w.id === key) ?? null
}

/** The entries `clean` makes something of. */
function cleanEntries<T>(raw: unknown, clean: (value: unknown) => T | null): Record<string, T> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]) => {
      const made = clean(value)
      return made ? [[key, made] as const] : []
    })
  )
}

export const cleanMapAtmospheres = (raw: unknown): MapAtmospheres =>
  cleanEntries(raw, (layers) => {
    const kept = cleanEntries(layers, cleanSaveAtmosphere)
    return Object.keys(kept).length ? kept : null
  })

export function cleanSaveAtmosphere(raw: unknown): SaveAtmosphereState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const weather = typeof v.weather === 'string' ? v.weather.trim() : ''
  const moodPreset = typeof v.moodPreset === 'string' ? (v.moodPreset as ZoneMoodPreset) : undefined
  const moodStrength = typeof v.moodStrength === 'number' && Number.isFinite(v.moodStrength) ? Math.max(0, Math.min(1, v.moodStrength)) : undefined
  const ambientTrack = typeof v.ambientTrack === 'string' && v.ambientTrack.trim() ? v.ambientTrack.trim() : undefined
  const effects = cleanVisualEffects(v.effects)
  const note = typeof v.note === 'string' && v.note.trim() ? v.note.trim() : undefined
  const updatedAt = typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : undefined
  if (!weather && !moodPreset && !ambientTrack && !effects.length && !note) return null
  return {
    weather: weather || 'clear',
    ...(moodPreset ? { moodPreset } : {}),
    ...(moodStrength !== undefined ? { moodStrength } : {}),
    ...(ambientTrack ? { ambientTrack } : {}),
    ...(effects.length ? { effects } : {}),
    ...(note ? { note } : {}),
    ...(updatedAt !== undefined ? { updatedAt } : {})
  }
}
