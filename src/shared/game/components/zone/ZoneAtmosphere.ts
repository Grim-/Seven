import type { ZoneRule } from '../../interfaces/ZoneRule'
import { Component, registerComponent, type TooltipRow } from '../../core'
import { cleanVisualEffects, type VisualEffectInstance } from '../../../visualEffects/types'

export type ZoneMoodPreset =
  | 'none'
  | 'hearth'
  | 'sanctuary'
  | 'blight'
  | 'frost'
  | 'crimson'
  | 'arcane'
  | 'dusk'
  | 'storm'

export const ZONE_MOOD_PRESETS: ZoneMoodPreset[] = [
  'none',
  'hearth',
  'sanctuary',
  'blight',
  'frost',
  'crimson',
  'arcane',
  'dusk',
  'storm'
]

/**
 * Pure data-defined ECS component controlling a Region or Place's ambient mood light
 * (wired to Seven's MoodGlow), ambient soundscape track, weather, and lighting note.
 */
export class ZoneAtmosphere extends Component implements ZoneRule {
  static readonly type: string = 'zone.atmosphere'
  static readonly LABEL: string = 'Zone Atmosphere'
  static readonly ICON: string = 'CloudRain'
  static readonly DESCRIPTION: string =
    'Drives ambient mood lighting (MoodGlow), soundscape music/audio, weather, and atmospheric lighting notes for a Region or Place.'
  static readonly PARAMS = {
    moodPreset: {
      kind: 'choice' as const,
      default: 'none',
      choices: ['none', 'hearth', 'sanctuary', 'blight', 'frost', 'crimson', 'arcane', 'dusk', 'storm'],
      description: 'Ambient mood lighting palette applied via MoodGlow when inside this zone.'
    },
    moodStrength: {
      kind: 'number' as const,
      min: 0,
      max: 1,
      default: 0.35,
      description: 'Intensity of the ambient mood light wash (0 = off, 1 = dramatic).'
    },
    weather: {
      kind: 'text' as const,
      default: '',
      description: 'Optional weather identifier active in this zone (e.g. rain, fog, storm, snow, ash).'
    },
    ambientTrack: {
      kind: 'text' as const,
      default: '',
      description: 'Legacy soundscape audio asset ID crossfaded in via AudioHost while inside this zone.'
    },
    musicTrack: {
      kind: 'text' as const,
      default: '',
      description: 'Optional Music channel audio asset ID crossfaded in while inside this zone.'
    },
    ambienceTrack: {
      kind: 'text' as const,
      default: '',
      description: 'Optional independent looping Ambience audio asset ID layered alongside Music.'
    },
    lightingNote: {
      kind: 'text' as const,
      default: '',
      description: 'Short narrative description of light, air, and sound passed to the Play DM.'
    },
    effects: {
      kind: 'visualEffects' as const,
      default: [],
      description: 'Stackable visual effects (weather, mood lighting, lens treatments, impact FX) active inside this zone.'
    }
  }

  get moodPreset(): ZoneMoodPreset {
    const raw = String(this.params.moodPreset || 'none') as ZoneMoodPreset
    return ZONE_MOOD_PRESETS.includes(raw) ? raw : 'none'
  }

  get moodStrength(): number {
    const n = Number(this.params.moodStrength)
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.35
  }

  get weather(): string {
    return String(this.params.weather || '').trim()
  }

  get ambientTrack(): string {
    return String(this.params.ambientTrack || '').trim()
  }

  get musicTrack(): string {
    return String(this.params.musicTrack || '').trim()
  }

  get ambienceTrack(): string {
    return String(this.params.ambienceTrack || '').trim()
  }

  get lightingNote(): string {
    return String(this.params.lightingNote || '').trim()
  }

  get effects(): VisualEffectInstance[] {
    return cleanVisualEffects(this.params.effects)
  }

  overridesRegion(): boolean {
    return true
  }

  zoneNotes(): string[] {
    const bits: string[] = []
    if (this.weather) bits.push(`weather: ${this.weather}`)
    if (this.moodPreset !== 'none') bits.push(`mood: ${this.moodPreset}`)
    if (this.lightingNote) bits.push(this.lightingNote)
    return bits.length ? [`Atmosphere: ${bits.join(' · ')}`] : []
  }


  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = []
    if (this.moodPreset !== 'none') rows.push({ label: 'Mood', value: this.moodPreset })
    if (this.weather) rows.push({ label: 'Weather', value: this.weather })
    if (this.effects.length) rows.push({ label: 'Effects', value: this.effects.map((e) => e.id).join(', ') })
    if (this.ambientTrack) rows.push({ label: 'Soundscape', value: this.ambientTrack })
    if (this.lightingNote) rows.push({ label: 'Atmosphere', value: this.lightingNote })
    return rows
  }
}

registerComponent(ZoneAtmosphere)
