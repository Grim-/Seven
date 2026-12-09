import { registerVisualEffect } from '../registry'

/** Ambient mood washes. Pure data: MoodGlow draws each one from its mood preset. */
const LIGHTING_EFFECTS = [
  {
    id: 'mood_hearth',
    label: 'Hearth',
    description: 'Warm amber firelight glow from hearth and torchlight.',
    icon: 'Flame',
    defaultIntensity: 0.42,
    moodPreset: 'hearth' as const,
    swatchVar: '--color-tint-amber'
  },
  {
    id: 'mood_sanctuary',
    label: 'Sanctuary',
    description: 'Calm sunlit emerald-gold light for safe havens.',
    icon: 'Sun',
    defaultIntensity: 0.36,
    moodPreset: 'sanctuary' as const,
    swatchVar: '--color-ok'
  },
  {
    id: 'mood_blight',
    label: 'Blight',
    description: 'Sickly venomous miasma wash for cursed ground.',
    icon: 'Droplets',
    defaultIntensity: 0.44,
    moodPreset: 'blight' as const,
    swatchVar: '--color-tint-green'
  },
  {
    id: 'mood_frost',
    label: 'Frostlight',
    description: 'Pale winter moonlit wash of crisp ice and mist.',
    icon: 'Snowflake',
    defaultIntensity: 0.4,
    moodPreset: 'frost' as const,
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'mood_crimson',
    label: 'Crimson',
    description: 'Ominous ember-red dread wash for danger or blood moons.',
    icon: 'Moon',
    defaultIntensity: 0.45,
    moodPreset: 'crimson' as const,
    swatchVar: '--color-alert'
  },
  {
    id: 'mood_arcane',
    label: 'Arcane',
    description: 'Luminous astral wash of mana and ley-line light.',
    icon: 'Sparkles',
    defaultIntensity: 0.42,
    moodPreset: 'arcane' as const,
    swatchVar: '--color-tint-purple'
  },
  {
    id: 'mood_dusk',
    label: 'Twilight',
    description: 'Deep sunset amber fading into evening shadow.',
    icon: 'Sunset',
    defaultIntensity: 0.4,
    moodPreset: 'dusk' as const,
    swatchVar: '--color-warn'
  },
  {
    id: 'mood_storm',
    label: 'Stormlight',
    description: 'Overcast steel-blue atmosphere beneath heavy clouds.',
    icon: 'Wind',
    defaultIntensity: 0.42,
    moodPreset: 'storm' as const,
    swatchVar: '--color-tint-sky'
  }
]

for (const e of LIGHTING_EFFECTS) {
  registerVisualEffect({ ...e, group: 'lighting', mode: 'continuous' })
}
