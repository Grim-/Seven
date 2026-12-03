import type { ZoneMoodPreset } from './components/zone/ZoneAtmosphere'

export type WeatherParticleKind = 'none' | 'rain' | 'storm' | 'snow' | 'fog' | 'ash' | 'petals' | 'eclipse'

export interface WeatherDef {
  id: string
  label: string
  description: string
  particles: WeatherParticleKind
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
  note?: string
  updatedAt?: number
}

export const BUILTIN_WEATHER_DEFS: readonly WeatherDef[] = [
  {
    id: 'clear',
    label: 'Clear Skies',
    description: 'Calm, unobstructed air and natural daylight or starlight.',
    particles: 'none',
    intensity: 0,
    moodPreset: 'none',
    moodStrength: 0
  },
  {
    id: 'rain',
    label: 'Steady Rain',
    description: 'Slanted silver rain streaking across rooftops and dirt roads.',
    particles: 'rain',
    intensity: 0.65,
    moodPreset: 'storm',
    moodStrength: 0.25
  },
  {
    id: 'storm',
    label: 'Thunderstorm',
    description: 'Driving rain, gale gusts, and occasional lightning flashes.',
    particles: 'storm',
    intensity: 1,
    moodPreset: 'storm',
    moodStrength: 0.45
  },
  {
    id: 'fog',
    label: 'Creeping Fog',
    description: 'Low drifting banks of pale mist muffling sound and sight.',
    particles: 'fog',
    intensity: 0.7,
    moodPreset: 'frost',
    moodStrength: 0.3
  },
  {
    id: 'snow',
    label: 'Falling Snow',
    description: 'Slow, drifting flakes dusting the ground in pale silence.',
    particles: 'snow',
    intensity: 0.75,
    moodPreset: 'frost',
    moodStrength: 0.35
  },
  {
    id: 'ash',
    label: 'Ember & Ash',
    description: 'Smoldering cinders and pale ash carried on hot winds.',
    particles: 'ash',
    intensity: 0.7,
    moodPreset: 'crimson',
    moodStrength: 0.38
  },
  {
    id: 'petals',
    label: 'Drifting Petals',
    description: 'Blossom petals and golden motes carried on a warm breeze.',
    particles: 'petals',
    intensity: 0.55,
    moodPreset: 'hearth',
    moodStrength: 0.22
  },
  {
    id: 'eclipse',
    label: 'Blood Eclipse',
    description: 'An unnatural dusk casts long crimson shadows across the realm.',
    particles: 'eclipse',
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

export function cleanSaveAtmosphere(raw: unknown): SaveAtmosphereState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const weather = typeof v.weather === 'string' ? v.weather.trim() : ''
  const moodPreset = typeof v.moodPreset === 'string' ? (v.moodPreset as ZoneMoodPreset) : undefined
  const moodStrength = typeof v.moodStrength === 'number' && Number.isFinite(v.moodStrength) ? Math.max(0, Math.min(1, v.moodStrength)) : undefined
  const ambientTrack = typeof v.ambientTrack === 'string' && v.ambientTrack.trim() ? v.ambientTrack.trim() : undefined
  const note = typeof v.note === 'string' && v.note.trim() ? v.note.trim() : undefined
  const updatedAt = typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : undefined
  if (!weather && !moodPreset && !ambientTrack && !note) return null
  return {
    weather: weather || 'clear',
    ...(moodPreset ? { moodPreset } : {}),
    ...(moodStrength !== undefined ? { moodStrength } : {}),
    ...(ambientTrack ? { ambientTrack } : {}),
    ...(note ? { note } : {}),
    ...(updatedAt !== undefined ? { updatedAt } : {})
  }
}
